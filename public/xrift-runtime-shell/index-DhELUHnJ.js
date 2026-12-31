import { importShared } from './__federation_fn_import-XWDrd14C.js';
import { al as publishXriftScenePostprocessingBaseline, am as findXriftSceneRuntimeBridge, an as XriftPlacementProvider, ao as HDRLoader, ap as EXRLoader, aq as InteractivityEngine, ar as INTERACTIVITY_EXECUTED_OPERATIONS, as as INTERACTIVITY_VALUE_OPERATIONS, at as XRIFT_SCENE_SKYBOX_USER_DATA_KEY, au as useXriftRuntimeScope, av as XRIFT_PLAYER_RUNTIME_USER_DATA_KEY, aw as useXriftPlacementId, ax as xriftPlacedId, ay as registerXriftInstanceStateRuntimeBridge, az as unregisterXriftInstanceStateRuntimeBridge, aA as XriftRuntimeScope, y as XriftShadowMapSettings, aB as XriftSceneRuntime, aC as createXriftAnimationRuntimeBridge, aD as XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY, w as XriftScriptParticleEmitter, s as XriftAudioSource, L as createXriftLightRuntimeBridge, aE as createXriftTextRuntimeBridge, aF as createXriftImageRuntimeBridge, p as XRIFT_LIGHT_RUNTIME_USER_DATA_KEY, aG as XRIFT_TEXT_RUNTIME_USER_DATA_KEY, aH as XRIFT_IMAGE_RUNTIME_USER_DATA_KEY, z as applyLightRuntimeState, aI as applyXriftTextRuntimeOverrides, aJ as applyXriftImageRuntimeOverrides, t as XriftInteractionTriggerRuntime, x as XriftScriptRoot, a5 as isCompiledScript, aK as withXriftPlacement, ad as resolveXriftGrabSources, u as XriftScriptHost, T as emitXriftInteraction, R as emitXriftGrabHold } from './interaction-trigger-runtime-CLyW2fKp.js';
import { T as Text, p as preloadFont } from './troika-three-text.esm-DQv4nlZM.js';
import { X as XriftInteractable } from './interactable-WLjhccgL.js';
import { _ as __vitePreload } from './preload-helper-Dea3Szod.js';
import { G as GLTFLoader, c as clone } from './GLTFLoader-D84pRISI.js';
import { DRACOLoader } from './__federation_shared_three/addons/loaders/DRACOLoader.js-DlFxvVqz.js';
import { KTX2Loader } from './__federation_shared_three/addons/loaders/KTX2Loader.js-BwPWH7AC.js';

/**
 * Coordinates this far below the mesh's own size are float noise, not shape.
 *
 * A vertex that lies exactly on a plane through the origin leaves a rotated
 * transform chain as something like 1e-32 instead of 0: sin(π) is 1.2e-16 in
 * floating point, and two such factors multiply. Rapier builds a tree over the
 * triangle centres and divides by their spread. A spread that is not zero but
 * below about 4.7e-38 overflows there, and the engine stops with
 * "RuntimeError: unreachable" — for every Collider in the world, the visitor's
 * own body included. Three triangles that share one centre are enough, which
 * is any quad modelled with a front and a back face.
 *
 * Writing the noise as the zero it stands for leaves every spread either
 * exactly zero or far above that range, so the same mesh registers the same
 * way whatever its Entity's rotation or scale.
 */
const XRIFT_COLLIDER_NOISE_RATIO = 1e-9;
/**
 * No coordinate may reach Rapier closer to zero than this without being zero.
 * Two different 32-bit floats of at least this size are at least 1e-31 apart.
 */
const XRIFT_COLLIDER_SMALLEST_COORDINATE = 1e-24;
/** Read accessors, not .array: imported glTF can have interleaved attributes. */
function bakeXriftColliderGeometry(position, index, matrix, flipWinding = false, 
/** The smallest scale applied to these vertices after this, by the body they are registered on. */
laterScale = 1) {
    if (position.count < 3)
        return null;
    if (matrix.length !== 16 || !matrix.every(Number.isFinite))
        throw new Error("衝突判定のTransformが不正です");
    const vertices = new Float32Array(position.count * 3);
    let extent = 0;
    for (let i = 0; i < position.count; i += 1) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
        const offset = i * 3;
        vertices[offset] = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
        vertices[offset + 1] = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
        vertices[offset + 2] = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
        if (!Number.isFinite(vertices[offset]) || !Number.isFinite(vertices[offset + 1]) || !Number.isFinite(vertices[offset + 2])) {
            throw new Error("衝突判定のメッシュに不正な頂点があります");
        }
        extent = Math.max(extent, Math.abs(vertices[offset]), Math.abs(vertices[offset + 1]), Math.abs(vertices[offset + 2]));
    }
    const scale = Number.isFinite(laterScale) && laterScale > 0 ? laterScale : 1;
    const noise = Math.max(extent * XRIFT_COLLIDER_NOISE_RATIO, XRIFT_COLLIDER_SMALLEST_COORDINATE / scale);
    for (let i = 0; i < vertices.length; i += 1) {
        if (Math.abs(vertices[i]) < noise)
            vertices[i] = 0;
    }
    const count = index?.count ?? position.count;
    if (count % 3 !== 0)
        throw new Error("衝突判定のメッシュが三角形になっていません");
    const triangles = [];
    for (let i = 0; i < count; i += 3) {
        const a = index ? index.getX(i) : i;
        const b = index ? index.getX(i + 1) : i + 1;
        const c = index ? index.getX(i + 2) : i + 2;
        if (![a, b, c].every((value) => Number.isInteger(value) && value >= 0 && value < position.count)) {
            throw new Error("衝突判定のメッシュに範囲外の頂点番号があります");
        }
        const abx = vertices[b * 3] - vertices[a * 3];
        const aby = vertices[b * 3 + 1] - vertices[a * 3 + 1];
        const abz = vertices[b * 3 + 2] - vertices[a * 3 + 2];
        const acx = vertices[c * 3] - vertices[a * 3];
        const acy = vertices[c * 3 + 1] - vertices[a * 3 + 1];
        const acz = vertices[c * 3 + 2] - vertices[a * 3 + 2];
        if (aby * acz - abz * acy === 0 && abz * acx - abx * acz === 0 && abx * acy - aby * acx === 0)
            continue;
        triangles.push(a, flipWinding ? c : b, flipWinding ? b : c);
    }
    return triangles.length ? { vertices, indices: new Uint32Array(triangles) } : null;
}
/** Rendering visibility/distance/materials must not switch physical floors off. */
function skipsXriftColliderObject(object, root) {
    return object.userData.xriftColliderExclude === true ||
        object.userData.xriftCollisionDisabled === true ||
        (object !== root && (object.userData.xriftRigidBodyBoundary === true ||
            object.userData.r3RapierType === "MeshCollider"));
}
/** Colliders use the owning body's coordinate space, not nested scaled groups. */
function findXriftColliderBody(root) {
    let parent = root.parent;
    while (parent) {
        if (parent.userData.xriftRigidBodyBoundary === true)
            return parent;
        parent = parent.parent;
    }
    return null;
}
function collectXriftMeshColliderShapes(root, collisionSpace = root) {
    root.updateWorldMatrix(true, true);
    if (root.matrixWorld.determinant() === 0)
        throw new Error("衝突判定のScaleに0が含まれています");
    collisionSpace.updateWorldMatrix(true, false);
    const inverse = collisionSpace.matrixWorld.clone().invert();
    // react-three-rapier multiplies the registered vertices by the body's world
    // scale. The noise threshold has to hold after that multiplication too.
    const space = collisionSpace.matrixWorld.elements;
    const spaceScale = [
        Math.hypot(space[0], space[1], space[2]) * (collisionSpace.matrixWorld.determinant() < 0 ? -1 : 1),
        Math.hypot(space[4], space[5], space[6]),
        Math.hypot(space[8], space[9], space[10]),
    ];
    const bodyScale = Math.min(Math.abs(spaceScale[0]), spaceScale[1], spaceScale[2]);
    const result = [];
    let candidateCount = 0;
    const append = (mesh, geometry, matrix, key, worldDeterminant) => {
        candidateCount += 1;
        const position = geometry.getAttribute("position");
        if (!position)
            return;
        const baked = bakeXriftColliderGeometry(position, geometry.getIndex(), matrix.elements, worldDeterminant < 0, bodyScale);
        if (!baked)
            return;
        // Bounding primitives retain the mesh's own orientation, unlike an AABB of
        // the entire Entity. Mesh colliders bake child transforms only once.
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        const center = mesh.position.clone();
        const scale = mesh.scale.clone();
        const rotation = mesh.quaternion.clone();
        matrix.decompose(center, rotation, scale);
        const box = geometry.boundingBox;
        const half = box ? box.getSize(mesh.position.clone()).multiplyScalar(0.5) : mesh.position.clone().set(0, 0, 0);
        if (box)
            box.getCenter(center).applyMatrix4(matrix);
        const ballCenter = geometry.boundingSphere?.center.clone().applyMatrix4(matrix) ?? center;
        const shape = {
            key, geometry: baked,
            position: [center.x, center.y, center.z],
            ballPosition: [ballCenter.x, ballCenter.y, ballCenter.z],
            quaternion: [rotation.x, rotation.y, rotation.z, rotation.w],
            halfExtents: [half.x * Math.abs(scale.x), half.y * Math.abs(scale.y), half.z * Math.abs(scale.z)],
            // A geometry that manages its own bounds can report a radius below zero until it has measured itself.
            radius: Math.max(0, (geometry.boundingSphere?.radius ?? 0) * Math.max(Math.abs(scale.x), Math.abs(scale.y), Math.abs(scale.z))),
            scale: spaceScale,
        };
        // Rapier accepts a box, ball or pose that is not a number, and then stops
        // the whole world's physics step a few frames later.
        if (![...shape.position, ...shape.ballPosition, ...shape.quaternion, ...shape.halfExtents, shape.radius].every(Number.isFinite)) {
            throw new Error("衝突判定のTransformが不正です");
        }
        result.push(shape);
    };
    const visit = (object) => {
        if (skipsXriftColliderObject(object, root))
            return;
        const mesh = object;
        if (mesh.isMesh && mesh.geometry) {
            const local = inverse.clone().multiply(mesh.matrixWorld);
            const instanced = mesh;
            if (instanced.isInstancedMesh) {
                const instanceMatrix = local.clone();
                for (let i = 0; i < instanced.count; i += 1) {
                    instanced.getMatrixAt(i, instanceMatrix);
                    append(mesh, mesh.geometry, local.clone().multiply(instanceMatrix), `${mesh.uuid}:${i}`, mesh.matrixWorld.determinant() * instanceMatrix.determinant());
                }
            }
            else
                append(mesh, mesh.geometry, local, mesh.uuid, mesh.matrixWorld.determinant());
        }
        for (const child of object.children)
            visit(child);
    };
    visit(root);
    if (candidateCount > 0 && result.length === 0)
        throw new Error("Mesh Colliderに有効な三角形がありません");
    return result;
}
/** Watch actual Three children, including asynchronous <primitive> replacement. */
function observeXriftColliderChildren(root, changed) {
    const observed = new Set();
    const onAdded = (event) => { attach(event.child); changed(); };
    const onRemoved = (event) => { detach(event.child); changed(); };
    const attach = (object) => {
        if (observed.has(object) || skipsXriftColliderObject(object, root))
            return;
        observed.add(object);
        object.addEventListener("childadded", onAdded);
        object.addEventListener("childremoved", onRemoved);
        for (const child of object.children)
            attach(child);
    };
    const detach = (object) => {
        observed.delete(object);
        object.removeEventListener("childadded", onAdded);
        object.removeEventListener("childremoved", onRemoved);
        for (const child of object.children)
            detach(child);
    };
    attach(root);
    return () => {
        for (const object of observed) {
            object.removeEventListener("childadded", onAdded);
            object.removeEventListener("childremoved", onRemoved);
        }
        observed.clear();
    };
}

const {Fragment:_Fragment$1,jsx:_jsx$3,jsxs:_jsxs$1} = await importShared('react/jsx-runtime');

const {createPortal: createPortal$1} = await importShared('@react-three/fiber');

const {Component: Component$1,createContext,useCallback,useContext,useEffect: useEffect$5,useLayoutEffect: useLayoutEffect$3,useMemo: useMemo$4,useRef: useRef$4,useState: useState$1} = await importShared('react');

const {BallCollider,ConvexHullCollider,CuboidCollider: CuboidCollider$1,TrimeshCollider,useRapier} = await importShared('@react-three/rapier');
const XriftColliderLoadContext = createContext(null);
/** After a trap Rapier cannot be called again. A shape it only refuses leaves it as it was. */
function isXriftEngineTrap(error) {
    return typeof WebAssembly !== "undefined" && error instanceof WebAssembly.RuntimeError;
}
/**
 * One shape that cannot be registered must not take the world it stands in with it.
 *
 * react-three-rapier registers a shape from an effect and throws there when
 * Rapier does not accept it. A published world has no boundary of its own
 * below XRift's, so the visitor lost the whole world to one prop's Collider.
 * The shape is left out and reported. Nothing is registered in its place: a
 * box where the author asked for a hull would be a different world from the
 * one in the editor.
 *
 * A trap is not a refusal. Passing it on shows the failure instead of a world
 * that looks loaded and cannot be walked.
 */
class XriftMeshColliderBoundary extends Component$1 {
    constructor() {
        super(...arguments);
        this.state = { refused: undefined };
        this.reported = false;
    }
    static getDerivedStateFromError(error) {
        return { refused: error ?? new Error("Mesh Collider") };
    }
    componentDidCatch(error) {
        // react-three-rapier retries the registration from each of its effects, so the same error arrives several times.
        if (this.reported || isXriftEngineTrap(error))
            return;
        this.reported = true;
        this.props.onRefused(error);
    }
    render() {
        const { refused } = this.state;
        if (refused === undefined)
            return this.props.children;
        if (isXriftEngineTrap(refused))
            throw refused;
        return null;
    }
}
const XRIFT_HULL_REFUSED = "Convex Hull（凸包）を作れないメッシュがあります。線のように細いメッシュにはBox Colliderを使ってください";
/** Child effects have created the actual Rapier shapes before this reports ready. */
function XriftCommittedMeshColliders({ projection, type, surface, report }) {
    const { world, rapier } = useRapier();
    const handles = useRef$4(new Map());
    // Rapier cannot build a convex hull from points that lie along a line. It is
    // asked here, with the vertices react-three-rapier will hand it, because the
    // answer otherwise arrives as an error thrown from an effect, and React Three
    // Fiber reports even a caught error to the page as an unhandled one.
    const refusedHulls = useMemo$4(() => {
        const refused = new Set();
        if (type !== "hull")
            return refused;
        for (const shape of projection.shapes) {
            const points = Float32Array.from(shape.geometry.vertices, (value, at) => value * shape.scale[at % 3]);
            const hull = rapier.ColliderDesc.convexHull(points)?.shape.intoRaw();
            if (hull)
                hull.free();
            else
                refused.add(shape.key);
        }
        return refused;
    }, [projection, rapier, type]);
    // The verifier is keyed by generation; old handles cannot satisfy a new load.
    useEffect$5(() => {
        if (refusedHulls.size > 0) {
            report(projection.revision, { status: "error", message: XRIFT_HULL_REFUSED });
            console.error("Mesh Colliderを物理空間に登録できませんでした:", XRIFT_HULL_REFUSED);
            return;
        }
        const valid = projection.shapes.every((shape) => {
            const collider = handles.current.get(shape.key);
            return collider !== undefined && world.getCollider(collider.handle) != null;
        });
        report(projection.revision, valid
            ? { status: "ready" }
            : { status: "error", message: "Mesh Colliderを物理空間に登録できませんでした" });
    }, [projection, refusedHulls, report, world]);
    // For what the question above did not foresee. It arrives after the verifier has found the handle missing, and says why.
    const refuse = useCallback((error) => {
        const reason = error instanceof Error ? error.message : String(error);
        report(projection.revision, { status: "error", message: `Mesh Colliderを物理空間に登録できませんでした: ${reason}` });
        console.error("Mesh Colliderを物理空間に登録できませんでした:", error);
    }, [projection.revision, report]);
    return _jsx$3(_Fragment$1, { children: projection.shapes.map((shape) => {
            if (refusedHulls.has(shape.key))
                return null;
            const key = `${projection.revision}:${type}:${shape.key}`;
            const ref = (collider) => {
                if (collider)
                    handles.current.set(shape.key, collider);
                else
                    handles.current.delete(shape.key);
            };
            return (_jsx$3(XriftMeshColliderBoundary, { onRefused: refuse, children: type === "cuboid" ? _jsx$3(CuboidCollider$1, { ref: ref, args: shape.halfExtents, position: shape.position, quaternion: shape.quaternion, ...surface })
                    : type === "ball" ? _jsx$3(BallCollider, { ref: ref, args: [shape.radius], position: shape.ballPosition, ...surface })
                        : type === "hull" ? _jsx$3(ConvexHullCollider, { ref: ref, args: [shape.geometry.vertices], ...surface })
                            : _jsx$3(TrimeshCollider, { ref: ref, args: [shape.geometry.vertices, shape.geometry.indices], ...surface }) }, key));
        }) });
}
/** Follow late model loads without remounting their scripts or rigid bodies. */
function XRiftStudioMeshColliders({ type, children, ...surface }) {
    const source = useRef$4(null);
    const tracker = useContext(XriftColliderLoadContext);
    const registration = useRef$4(null);
    const revision = useRef$4(0);
    const [projection, setProjection] = useState$1({ shapes: [], body: null, revision: 0 });
    useLayoutEffect$3(() => {
        const resource = tracker?.register() ?? null;
        registration.current = resource;
        return () => { resource?.dispose(); registration.current = null; };
    }, [tracker]);
    const report = useCallback((forRevision, state) => {
        if (forRevision === revision.current)
            registration.current?.update(state);
    }, []);
    useLayoutEffect$3(() => {
        const root = source.current;
        if (!root)
            return;
        let active = true;
        let queued = false;
        const refresh = () => {
            if (!active)
                return;
            const nextRevision = ++revision.current;
            registration.current?.update({ status: "loading" });
            try {
                const body = findXriftColliderBody(root);
                setProjection({ body, shapes: collectXriftMeshColliderShapes(root, body ?? root), revision: nextRevision });
            }
            catch (error) {
                // Never mark this failed generation ready through an empty projection.
                const message = error instanceof Error ? error.message : String(error);
                setProjection({ shapes: [], body: null, revision: -nextRevision });
                registration.current?.update({ status: "error", message });
                console.error("Mesh Colliderを生成できませんでした:", error);
            }
        };
        const schedule = () => {
            if (queued)
                return;
            queued = true;
            // Block startup immediately, not only after the queued React update.
            registration.current?.update({ status: "loading" });
            queueMicrotask(() => { queued = false; refresh(); });
        };
        const stop = observeXriftColliderChildren(root, schedule);
        refresh();
        return () => { active = false; revision.current += 1; stop(); };
    }, [children, type, tracker]);
    const colliders = projection.revision > 0
        ? _jsx$3(XriftCommittedMeshColliders, { projection: projection, type: type, surface: surface, report: report }, projection.revision)
        : null;
    return (_jsxs$1("group", { userData: { r3RapierType: "MeshCollider" }, children: [_jsx$3("group", { ref: source, children: children }), projection.body ? createPortal$1(colliders, projection.body) : colliders] }));
}

const {Component} = await importShared('react');

/**
 * Keeps a placed Item's failure to that Item.
 *
 * An Item is somebody else's code, loaded after the world is already drawn.
 * XRift draws a world inside one error boundary, so an Item that threw took the
 * whole world with it: the visitor was told the world could not be loaded when
 * one object in it could not. The Item is left out and the error goes to the
 * console. Nothing is drawn in its place: the official Item draws its
 * placeholder box only for an Item it could not fetch and does not export it,
 * and a look-alike made here would be a second thing to keep in step with it.
 */
class XriftPlacedItemBoundary extends Component {
    constructor() {
        super(...arguments);
        this.state = { failed: false };
    }
    static getDerivedStateFromError() {
        return { failed: true };
    }
    componentDidCatch(error) {
        console.error(`[XRift Studio] アイテム（${this.props.itemId}）を表示できませんでした。`, error);
    }
    render() {
        return this.state.failed ? null : this.props.children;
    }
}

const {Audio,PositionalAudio} = await importShared('three');

let installed = false;
/** Three's source disconnect is idempotent, but its panner disconnect is not.
 * Remote Items can dispose the same sound during effect replay and teardown.
 * Keep the normal audio graph and only tolerate the already-removed edge. */
function installPositionalAudioCleanup() {
    if (installed)
        return;
    installed = true;
    PositionalAudio.prototype.disconnect = function disconnect() {
        Audio.prototype.disconnect.call(this);
        try {
            this.panner.disconnect(this.gain);
        }
        catch (error) {
            if (!(error instanceof Error) || error.name !== "InvalidAccessError")
                throw error;
        }
        return this;
    };
}

/**
 * @module CopyShader
 * @three_import import { CopyShader } from 'three/addons/shaders/CopyShader.js';
 */

/**
 * Full-screen copy shader pass.
 *
 * @constant
 * @type {ShaderMaterial~Shader}
 */
const CopyShader = {

	name: 'CopyShader',

	uniforms: {

		'tDiffuse': { value: null },
		'opacity': { value: 1.0 }

	},

	vertexShader: /* glsl */`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,

	fragmentShader: /* glsl */`

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}`

};

const {BufferGeometry: BufferGeometry$4,Float32BufferAttribute: Float32BufferAttribute$2,OrthographicCamera,Mesh: Mesh$7} = await importShared('three');


/**
 * Abstract base class for all post processing passes.
 *
 * This module is only relevant for post processing with {@link WebGLRenderer}.
 *
 * @abstract
 * @three_import import { Pass } from 'three/addons/postprocessing/Pass.js';
 */
class Pass {

	/**
	 * Constructs a new pass.
	 */
	constructor() {

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isPass = true;

		/**
		 * If set to `true`, the pass is processed by the composer.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.enabled = true;

		/**
		 * If set to `true`, the pass indicates to swap read and write buffer after rendering.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.needsSwap = true;

		/**
		 * If set to `true`, the pass clears its buffer before rendering
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.clear = false;

		/**
		 * If set to `true`, the result of the pass is rendered to screen. The last pass in the composers
		 * pass chain gets automatically rendered to screen, no matter how this property is configured.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.renderToScreen = false;

	}

	/**
	 * Sets the size of the pass.
	 *
	 * @abstract
	 * @param {number} width - The width to set.
	 * @param {number} height - The height to set.
	 */
	setSize( /* width, height */ ) {}

	/**
	 * This method holds the render logic of a pass. It must be implemented in all derived classes.
	 *
	 * @abstract
	 * @param {WebGLRenderer} renderer - The renderer.
	 * @param {WebGLRenderTarget} writeBuffer - The write buffer. This buffer is intended as the rendering
	 * destination for the pass.
	 * @param {WebGLRenderTarget} readBuffer - The read buffer. The pass can access the result from the
	 * previous pass from this buffer.
	 * @param {number} deltaTime - The delta time in seconds.
	 * @param {boolean} maskActive - Whether masking is active or not.
	 */
	render( /* renderer, writeBuffer, readBuffer, deltaTime, maskActive */ ) {

		console.error( 'THREE.Pass: .render() must be implemented in derived pass.' );

	}

	/**
	 * Frees the GPU-related resources allocated by this instance. Call this
	 * method whenever the pass is no longer used in your app.
	 *
	 * @abstract
	 */
	dispose() {}

}

// Helper for passes that need to fill the viewport with a single quad.

const _camera = new OrthographicCamera( -1, 1, 1, -1, 0, 1 );

// https://github.com/mrdoob/three.js/pull/21358

class FullscreenTriangleGeometry extends BufferGeometry$4 {

	constructor() {

		super();

		this.setAttribute( 'position', new Float32BufferAttribute$2( [ -1, 3, 0, -1, -1, 0, 3, -1, 0 ], 3 ) );
		this.setAttribute( 'uv', new Float32BufferAttribute$2( [ 0, 2, 0, 0, 2, 0 ], 2 ) );

	}

}

const _geometry = new FullscreenTriangleGeometry();


/**
 * This module is a helper for passes which need to render a full
 * screen effect which is quite common in context of post processing.
 *
 * The intended usage is to reuse a single full screen quad for rendering
 * subsequent passes by just reassigning the `material` reference.
 *
 * This module can only be used with {@link WebGLRenderer}.
 *
 * @augments Mesh
 * @three_import import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
 */
class FullScreenQuad {

	/**
	 * Constructs a new full screen quad.
	 *
	 * @param {?Material} material - The material to render te full screen quad with.
	 */
	constructor( material ) {

		this._mesh = new Mesh$7( _geometry, material );

	}

	/**
	 * Frees the GPU-related resources allocated by this instance. Call this
	 * method whenever the instance is no longer used in your app.
	 */
	dispose() {

		this._mesh.geometry.dispose();

	}

	/**
	 * Renders the full screen quad.
	 *
	 * @param {WebGLRenderer} renderer - The renderer.
	 */
	render( renderer ) {

		renderer.render( this._mesh, _camera );

	}

	/**
	 * The quad's material.
	 *
	 * @type {?Material}
	 */
	get material() {

		return this._mesh.material;

	}

	set material( value ) {

		this._mesh.material = value;

	}

}

const {ShaderMaterial: ShaderMaterial$6,UniformsUtils: UniformsUtils$4} = await importShared('three');

/**
 * This pass can be used to create a post processing effect
 * with a raw GLSL shader object. Useful for implementing custom
 * effects.
 *
 * ```js
 * const fxaaPass = new ShaderPass( FXAAShader );
 * composer.addPass( fxaaPass );
 * ```
 *
 * @augments Pass
 * @three_import import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
 */
class ShaderPass extends Pass {

	/**
	 * Constructs a new shader pass.
	 *
	 * @param {Object|ShaderMaterial} [shader] - A shader object holding vertex and fragment shader as well as
	 * defines and uniforms. It's also valid to pass a custom shader material.
	 * @param {string} [textureID='tDiffuse'] - The name of the texture uniform that should sample
	 * the read buffer.
	 */
	constructor( shader, textureID = 'tDiffuse' ) {

		super();

		/**
		 * The name of the texture uniform that should sample the read buffer.
		 *
		 * @type {string}
		 * @default 'tDiffuse'
		 */
		this.textureID = textureID;

		/**
		 * The pass uniforms.
		 *
		 * @type {?Object}
		 */
		this.uniforms = null;

		/**
		 * The pass material.
		 *
		 * @type {?ShaderMaterial}
		 */
		this.material = null;

		if ( shader instanceof ShaderMaterial$6 ) {

			this.uniforms = shader.uniforms;

			this.material = shader;

		} else if ( shader ) {

			this.uniforms = UniformsUtils$4.clone( shader.uniforms );

			this.material = new ShaderMaterial$6( {

				name: ( shader.name !== undefined ) ? shader.name : 'unspecified',
				defines: Object.assign( {}, shader.defines ),
				uniforms: this.uniforms,
				vertexShader: shader.vertexShader,
				fragmentShader: shader.fragmentShader

			} );

		}

		// internals

		this._fsQuad = new FullScreenQuad( this.material );

	}

	/**
	 * Performs the shader pass.
	 *
	 * @param {WebGLRenderer} renderer - The renderer.
	 * @param {WebGLRenderTarget} writeBuffer - The write buffer. This buffer is intended as the rendering
	 * destination for the pass.
	 * @param {WebGLRenderTarget} readBuffer - The read buffer. The pass can access the result from the
	 * previous pass from this buffer.
	 * @param {number} deltaTime - The delta time in seconds.
	 * @param {boolean} maskActive - Whether masking is active or not.
	 */
	render( renderer, writeBuffer, readBuffer /*, deltaTime, maskActive */ ) {

		if ( this.uniforms[ this.textureID ] ) {

			this.uniforms[ this.textureID ].value = readBuffer.texture;

		}

		this._fsQuad.material = this.material;

		if ( this.renderToScreen ) {

			renderer.setRenderTarget( null );
			this._fsQuad.render( renderer );

		} else {

			renderer.setRenderTarget( writeBuffer );
			// TODO: Avoid using autoClear properties, see https://github.com/mrdoob/three.js/pull/15571#issuecomment-465669600
			if ( this.clear ) renderer.clear( renderer.autoClearColor, renderer.autoClearDepth, renderer.autoClearStencil );
			this._fsQuad.render( renderer );

		}

	}

	/**
	 * Frees the GPU-related resources allocated by this instance. Call this
	 * method whenever the pass is no longer used in your app.
	 */
	dispose() {

		this.material.dispose();

		this._fsQuad.dispose();

	}

}

/**
 * This pass can be used to define a mask during post processing.
 * Meaning only areas of subsequent post processing are affected
 * which lie in the masking area of this pass. Internally, the masking
 * is implemented with the stencil buffer.
 *
 * ```js
 * const maskPass = new MaskPass( scene, camera );
 * composer.addPass( maskPass );
 * ```
 *
 * @augments Pass
 * @three_import import { MaskPass } from 'three/addons/postprocessing/MaskPass.js';
 */
class MaskPass extends Pass {

	/**
	 * Constructs a new mask pass.
	 *
	 * @param {Scene} scene - The 3D objects in this scene will define the mask.
	 * @param {Camera} camera - The camera.
	 */
	constructor( scene, camera ) {

		super();

		/**
		 * The scene that defines the mask.
		 *
		 * @type {Scene}
		 */
		this.scene = scene;

		/**
		 * The camera.
		 *
		 * @type {Camera}
		 */
		this.camera = camera;

		/**
		 * Overwritten to perform a clear operation by default.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.clear = true;

		/**
		 * Overwritten to disable the swap.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.needsSwap = false;

		/**
		 * Whether to inverse the mask or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.inverse = false;

	}

	/**
	 * Performs a mask pass with the configured scene and camera.
	 *
	 * @param {WebGLRenderer} renderer - The renderer.
	 * @param {WebGLRenderTarget} writeBuffer - The write buffer. This buffer is intended as the rendering
	 * destination for the pass.
	 * @param {WebGLRenderTarget} readBuffer - The read buffer. The pass can access the result from the
	 * previous pass from this buffer.
	 * @param {number} deltaTime - The delta time in seconds.
	 * @param {boolean} maskActive - Whether masking is active or not.
	 */
	render( renderer, writeBuffer, readBuffer /*, deltaTime, maskActive */ ) {

		const context = renderer.getContext();
		const state = renderer.state;

		// don't update color or depth

		state.buffers.color.setMask( false );
		state.buffers.depth.setMask( false );

		// lock buffers

		state.buffers.color.setLocked( true );
		state.buffers.depth.setLocked( true );

		// set up stencil

		let writeValue, clearValue;

		if ( this.inverse ) {

			writeValue = 0;
			clearValue = 1;

		} else {

			writeValue = 1;
			clearValue = 0;

		}

		state.buffers.stencil.setTest( true );
		state.buffers.stencil.setOp( context.REPLACE, context.REPLACE, context.REPLACE );
		state.buffers.stencil.setFunc( context.ALWAYS, writeValue, 0xffffffff );
		state.buffers.stencil.setClear( clearValue );
		state.buffers.stencil.setLocked( true );

		// draw into the stencil buffer

		renderer.setRenderTarget( readBuffer );
		if ( this.clear ) renderer.clear();
		renderer.render( this.scene, this.camera );

		renderer.setRenderTarget( writeBuffer );
		if ( this.clear ) renderer.clear();
		renderer.render( this.scene, this.camera );

		// unlock color and depth buffer and make them writable for subsequent rendering/clearing

		state.buffers.color.setLocked( false );
		state.buffers.depth.setLocked( false );

		state.buffers.color.setMask( true );
		state.buffers.depth.setMask( true );

		// only render where stencil is set to 1

		state.buffers.stencil.setLocked( false );
		state.buffers.stencil.setFunc( context.EQUAL, 1, 0xffffffff ); // draw if == 1
		state.buffers.stencil.setOp( context.KEEP, context.KEEP, context.KEEP );
		state.buffers.stencil.setLocked( true );

	}

}

/**
 * This pass can be used to clear a mask previously defined with {@link MaskPass}.
 *
 * ```js
 * const clearPass = new ClearMaskPass();
 * composer.addPass( clearPass );
 * ```
 *
 * @augments Pass
 */
class ClearMaskPass extends Pass {

	/**
	 * Constructs a new clear mask pass.
	 */
	constructor() {

		super();

		/**
		 * Overwritten to disable the swap.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.needsSwap = false;

	}

	/**
	 * Performs the clear of the currently defined mask.
	 *
	 * @param {WebGLRenderer} renderer - The renderer.
	 * @param {WebGLRenderTarget} writeBuffer - The write buffer. This buffer is intended as the rendering
	 * destination for the pass.
	 * @param {WebGLRenderTarget} readBuffer - The read buffer. The pass can access the result from the
	 * previous pass from this buffer.
	 * @param {number} deltaTime - The delta time in seconds.
	 * @param {boolean} maskActive - Whether masking is active or not.
	 */
	render( renderer /*, writeBuffer, readBuffer, deltaTime, maskActive */ ) {

		renderer.state.buffers.stencil.setLocked( false );
		renderer.state.buffers.stencil.setTest( false );

	}

}

const {HalfFloatType: HalfFloatType$6,NoBlending: NoBlending$1,Timer,Vector2: Vector2$6,WebGLRenderTarget: WebGLRenderTarget$4} = await importShared('three');

/**
 * Used to implement post-processing effects in three.js.
 * The class manages a chain of post-processing passes to produce the final visual result.
 * Post-processing passes are executed in order of their addition/insertion.
 * The last pass is automatically rendered to screen.
 *
 * This module can only be used with {@link WebGLRenderer}.
 *
 * ```js
 * const composer = new EffectComposer( renderer );
 *
 * // adding some passes
 * const renderPass = new RenderPass( scene, camera );
 * composer.addPass( renderPass );
 *
 * const glitchPass = new GlitchPass();
 * composer.addPass( glitchPass );
 *
 * const outputPass = new OutputPass()
 * composer.addPass( outputPass );
 *
 * function animate() {
 *
 * 	composer.render(); // instead of renderer.render()
 *
 * }
 * ```
 *
 * @three_import import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
 */
class EffectComposer {

	/**
	 * Constructs a new effect composer.
	 *
	 * @param {WebGLRenderer} renderer - The renderer.
	 * @param {WebGLRenderTarget} [renderTarget] - This render target and a clone will
	 * be used as the internal read and write buffers. If not given, the composer creates
	 * the buffers automatically.
	 */
	constructor( renderer, renderTarget ) {

		/**
		 * The renderer.
		 *
		 * @type {WebGLRenderer}
		 */
		this.renderer = renderer;

		this._pixelRatio = renderer.getPixelRatio();

		if ( renderTarget === undefined ) {

			const size = renderer.getSize( new Vector2$6() );
			this._width = size.width;
			this._height = size.height;

			renderTarget = new WebGLRenderTarget$4( this._width * this._pixelRatio, this._height * this._pixelRatio, { type: HalfFloatType$6 } );
			renderTarget.texture.name = 'EffectComposer.rt1';

		} else {

			this._width = renderTarget.width;
			this._height = renderTarget.height;

		}

		this.renderTarget1 = renderTarget;
		this.renderTarget2 = renderTarget.clone();
		this.renderTarget2.texture.name = 'EffectComposer.rt2';

		/**
		 * A reference to the internal write buffer. Passes usually write
		 * their result into this buffer.
		 *
		 * @type {WebGLRenderTarget}
		 */
		this.writeBuffer = this.renderTarget1;

		/**
		 * A reference to the internal read buffer. Passes usually read
		 * the previous render result from this buffer.
		 *
		 * @type {WebGLRenderTarget}
		 */
		this.readBuffer = this.renderTarget2;

		/**
		 * Whether the final pass is rendered to the screen (default framebuffer) or not.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.renderToScreen = true;

		/**
		 * An array representing the (ordered) chain of post-processing passes.
		 *
		 * @type {Array<Pass>}
		 */
		this.passes = [];

		/**
		 * A copy pass used for internal swap operations.
		 *
		 * @private
		 * @type {ShaderPass}
		 */
		this.copyPass = new ShaderPass( CopyShader );
		this.copyPass.material.blending = NoBlending$1;

		/**
		 * The internal timer for managing time data.
		 *
		 * @private
		 * @type {Timer}
		 */
		this.timer = new Timer();

	}

	/**
	 * Swaps the internal read/write buffers.
	 */
	swapBuffers() {

		const tmp = this.readBuffer;
		this.readBuffer = this.writeBuffer;
		this.writeBuffer = tmp;

	}

	/**
	 * Adds the given pass to the pass chain.
	 *
	 * @param {Pass} pass - The pass to add.
	 */
	addPass( pass ) {

		this.passes.push( pass );
		pass.setSize( this._width * this._pixelRatio, this._height * this._pixelRatio );

	}

	/**
	 * Inserts the given pass at a given index.
	 *
	 * @param {Pass} pass - The pass to insert.
	 * @param {number} index - The index into the pass chain.
	 */
	insertPass( pass, index ) {

		this.passes.splice( index, 0, pass );
		pass.setSize( this._width * this._pixelRatio, this._height * this._pixelRatio );

	}

	/**
	 * Removes the given pass from the pass chain.
	 *
	 * @param {Pass} pass - The pass to remove.
	 */
	removePass( pass ) {

		const index = this.passes.indexOf( pass );

		if ( index !== -1 ) {

			this.passes.splice( index, 1 );

		}

	}

	/**
	 * Returns `true` if the pass for the given index is the last enabled pass in the pass chain.
	 *
	 * @param {number} passIndex - The pass index.
	 * @return {boolean} Whether the pass for the given index is the last pass in the pass chain.
	 */
	isLastEnabledPass( passIndex ) {

		for ( let i = passIndex + 1; i < this.passes.length; i ++ ) {

			if ( this.passes[ i ].enabled ) {

				return false;

			}

		}

		return true;

	}

	/**
	 * Executes all enabled post-processing passes in order to produce the final frame.
	 *
	 * @param {number} deltaTime - The delta time in seconds. If not given, the composer computes
	 * its own time delta value.
	 */
	render( deltaTime ) {

		// deltaTime value is in seconds

		this.timer.update();

		if ( deltaTime === undefined ) {

			deltaTime = this.timer.getDelta();

		}

		const currentRenderTarget = this.renderer.getRenderTarget();

		let maskActive = false;

		for ( let i = 0, il = this.passes.length; i < il; i ++ ) {

			const pass = this.passes[ i ];

			if ( pass.enabled === false ) continue;

			pass.renderToScreen = ( this.renderToScreen && this.isLastEnabledPass( i ) );
			pass.render( this.renderer, this.writeBuffer, this.readBuffer, deltaTime, maskActive );

			if ( pass.needsSwap ) {

				if ( maskActive ) {

					const context = this.renderer.getContext();
					const stencil = this.renderer.state.buffers.stencil;

					//context.stencilFunc( context.NOTEQUAL, 1, 0xffffffff );
					stencil.setFunc( context.NOTEQUAL, 1, 0xffffffff );

					this.copyPass.render( this.renderer, this.writeBuffer, this.readBuffer, deltaTime );

					//context.stencilFunc( context.EQUAL, 1, 0xffffffff );
					stencil.setFunc( context.EQUAL, 1, 0xffffffff );

				}

				this.swapBuffers();

			}

			if ( MaskPass !== undefined ) {

				if ( pass instanceof MaskPass ) {

					maskActive = true;

				} else if ( pass instanceof ClearMaskPass ) {

					maskActive = false;

				}

			}

		}

		this.renderer.setRenderTarget( currentRenderTarget );

	}

	/**
	 * Resets the internal state of the EffectComposer.
	 *
	 * @param {WebGLRenderTarget} [renderTarget] - This render target has the same purpose like
	 * the one from the constructor. If set, it is used to setup the read and write buffers.
	 */
	reset( renderTarget ) {

		if ( renderTarget === undefined ) {

			const size = this.renderer.getSize( new Vector2$6() );
			this._pixelRatio = this.renderer.getPixelRatio();
			this._width = size.width;
			this._height = size.height;

			renderTarget = this.renderTarget1.clone();
			renderTarget.setSize( this._width * this._pixelRatio, this._height * this._pixelRatio );

		}

		this.renderTarget1.dispose();
		this.renderTarget2.dispose();
		this.renderTarget1 = renderTarget;
		this.renderTarget2 = renderTarget.clone();

		this.writeBuffer = this.renderTarget1;
		this.readBuffer = this.renderTarget2;

	}

	/**
	 * Resizes the internal read and write buffers as well as all passes. Similar to {@link WebGLRenderer#setSize},
	 * this method honors the current pixel ration.
	 *
	 * @param {number} width - The width in logical pixels.
	 * @param {number} height - The height in logical pixels.
	 */
	setSize( width, height ) {

		this._width = width;
		this._height = height;

		const effectiveWidth = this._width * this._pixelRatio;
		const effectiveHeight = this._height * this._pixelRatio;

		this.renderTarget1.setSize( effectiveWidth, effectiveHeight );
		this.renderTarget2.setSize( effectiveWidth, effectiveHeight );

		for ( let i = 0; i < this.passes.length; i ++ ) {

			this.passes[ i ].setSize( effectiveWidth, effectiveHeight );

		}

	}

	/**
	 * Sets device pixel ratio. This is usually used for HiDPI device to prevent blurring output.
	 * Setting the pixel ratio will automatically resize the composer.
	 *
	 * @param {number} pixelRatio - The pixel ratio to set.
	 */
	setPixelRatio( pixelRatio ) {

		this._pixelRatio = pixelRatio;

		this.setSize( this._width, this._height );

	}

	/**
	 * Frees the GPU-related resources allocated by this instance. Call this
	 * method whenever the composer is no longer used in your app.
	 */
	dispose() {

		this.renderTarget1.dispose();
		this.renderTarget2.dispose();

		this.copyPass.dispose();

	}

}

const {Color: Color$9} = await importShared('three');

/**
 * This class represents a render pass. It takes a camera and a scene and produces
 * a beauty pass for subsequent post processing effects.
 *
 * ```js
 * const renderPass = new RenderPass( scene, camera );
 * composer.addPass( renderPass );
 * ```
 *
 * @augments Pass
 * @three_import import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
 */
class RenderPass extends Pass {

	/**
	 * Constructs a new render pass.
	 *
	 * @param {Scene} scene - The scene to render.
	 * @param {Camera} camera - The camera.
	 * @param {?Material} [overrideMaterial=null] - The override material. If set, this material is used
	 * for all objects in the scene.
	 * @param {?(number|Color|string)} [clearColor=null] - The clear color of the render pass.
	 * @param {?number} [clearAlpha=null] - The clear alpha of the render pass.
	 */
	constructor( scene, camera, overrideMaterial = null, clearColor = null, clearAlpha = null ) {

		super();

		/**
		 * The scene to render.
		 *
		 * @type {Scene}
		 */
		this.scene = scene;

		/**
		 * The camera.
		 *
		 * @type {Camera}
		 */
		this.camera = camera;

		/**
		 * The override material. If set, this material is used
		 * for all objects in the scene.
		 *
		 * @type {?Material}
		 * @default null
		 */
		this.overrideMaterial = overrideMaterial;

		/**
		 * The clear color of the render pass.
		 *
		 * @type {?(number|Color|string)}
		 * @default null
		 */
		this.clearColor = clearColor;

		/**
		 * The clear alpha of the render pass.
		 *
		 * @type {?number}
		 * @default null
		 */
		this.clearAlpha = clearAlpha;

		/**
		 * Overwritten to perform a clear operation by default.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.clear = true;

		/**
		 * If set to `true`, only the depth can be cleared when `clear` is to `false`.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.clearDepth = false;

		/**
		 * Overwritten to disable the swap.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.needsSwap = false;

		/**
		 * This flag indicates that this pass renders the scene itself.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isRenderPass = true;

		this._oldClearColor = new Color$9();

	}

	/**
	 * Performs a beauty pass with the configured scene and camera.
	 *
	 * @param {WebGLRenderer} renderer - The renderer.
	 * @param {WebGLRenderTarget} writeBuffer - The write buffer. This buffer is intended as the rendering
	 * destination for the pass.
	 * @param {WebGLRenderTarget} readBuffer - The read buffer. The pass can access the result from the
	 * previous pass from this buffer.
	 * @param {number} deltaTime - The delta time in seconds.
	 * @param {boolean} maskActive - Whether masking is active or not.
	 */
	render( renderer, writeBuffer, readBuffer /*, deltaTime, maskActive */ ) {

		const oldAutoClear = renderer.autoClear;
		renderer.autoClear = false;

		let oldClearAlpha, oldOverrideMaterial;

		if ( this.overrideMaterial !== null ) {

			oldOverrideMaterial = this.scene.overrideMaterial;

			this.scene.overrideMaterial = this.overrideMaterial;

		}

		if ( this.clearColor !== null ) {

			renderer.getClearColor( this._oldClearColor );
			renderer.setClearColor( this.clearColor, renderer.getClearAlpha() );

		}

		if ( this.clearAlpha !== null ) {

			oldClearAlpha = renderer.getClearAlpha();
			renderer.setClearAlpha( this.clearAlpha );

		}

		if ( this.clearDepth == true ) {

			renderer.clearDepth();

		}

		renderer.setRenderTarget( this.renderToScreen ? null : readBuffer );

		if ( this.clear === true ) {

			// TODO: Avoid using autoClear properties, see https://github.com/mrdoob/three.js/pull/15571#issuecomment-465669600
			renderer.clear( renderer.autoClearColor, renderer.autoClearDepth, renderer.autoClearStencil );

		}

		renderer.render( this.scene, this.camera );

		// restore

		if ( this.clearColor !== null ) {

			renderer.setClearColor( this._oldClearColor );

		}

		if ( this.clearAlpha !== null ) {

			renderer.setClearAlpha( oldClearAlpha );

		}

		if ( this.overrideMaterial !== null ) {

			this.scene.overrideMaterial = oldOverrideMaterial;

		}

		renderer.autoClear = oldAutoClear;

	}

}

/**
 * A utility class providing noise functions.
 *
 * The code is based on [Simplex noise demystified](https://web.archive.org/web/20210210162332/http://staffwww.itn.liu.se/~stegu/simplexnoise/simplexnoise.pdf)
 * by Stefan Gustavson, 2005.
 *
 * @three_import import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
 */
class SimplexNoise {

	/**
	 * Constructs a new simplex noise object.
	 *
	 * @param {Object} [r=Math] - A math utility class that holds a `random()` method. This makes it
	 * possible to pass in custom random number generator.
	 */
	constructor( r = Math ) {

		this.grad3 = [[ 1, 1, 0 ], [ -1, 1, 0 ], [ 1, -1, 0 ], [ -1, -1, 0 ],
			[ 1, 0, 1 ], [ -1, 0, 1 ], [ 1, 0, -1 ], [ -1, 0, -1 ],
			[ 0, 1, 1 ], [ 0, -1, 1 ], [ 0, 1, -1 ], [ 0, -1, -1 ]];

		this.grad4 = [[ 0, 1, 1, 1 ], [ 0, 1, 1, -1 ], [ 0, 1, -1, 1 ], [ 0, 1, -1, -1 ],
			[ 0, -1, 1, 1 ], [ 0, -1, 1, -1 ], [ 0, -1, -1, 1 ], [ 0, -1, -1, -1 ],
			[ 1, 0, 1, 1 ], [ 1, 0, 1, -1 ], [ 1, 0, -1, 1 ], [ 1, 0, -1, -1 ],
			[ -1, 0, 1, 1 ], [ -1, 0, 1, -1 ], [ -1, 0, -1, 1 ], [ -1, 0, -1, -1 ],
			[ 1, 1, 0, 1 ], [ 1, 1, 0, -1 ], [ 1, -1, 0, 1 ], [ 1, -1, 0, -1 ],
			[ -1, 1, 0, 1 ], [ -1, 1, 0, -1 ], [ -1, -1, 0, 1 ], [ -1, -1, 0, -1 ],
			[ 1, 1, 1, 0 ], [ 1, 1, -1, 0 ], [ 1, -1, 1, 0 ], [ 1, -1, -1, 0 ],
			[ -1, 1, 1, 0 ], [ -1, 1, -1, 0 ], [ -1, -1, 1, 0 ], [ -1, -1, -1, 0 ]];

		this.p = [];

		for ( let i = 0; i < 256; i ++ ) {

			this.p[ i ] = Math.floor( r.random() * 256 );

		}

		// To remove the need for index wrapping, double the permutation table length
		this.perm = [];

		for ( let i = 0; i < 512; i ++ ) {

			this.perm[ i ] = this.p[ i & 255 ];

		}

		// A lookup table to traverse the simplex around a given point in 4D.
		// Details can be found where this table is used, in the 4D noise method.
		this.simplex = [
			[ 0, 1, 2, 3 ], [ 0, 1, 3, 2 ], [ 0, 0, 0, 0 ], [ 0, 2, 3, 1 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 1, 2, 3, 0 ],
			[ 0, 2, 1, 3 ], [ 0, 0, 0, 0 ], [ 0, 3, 1, 2 ], [ 0, 3, 2, 1 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 1, 3, 2, 0 ],
			[ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ],
			[ 1, 2, 0, 3 ], [ 0, 0, 0, 0 ], [ 1, 3, 0, 2 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 2, 3, 0, 1 ], [ 2, 3, 1, 0 ],
			[ 1, 0, 2, 3 ], [ 1, 0, 3, 2 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 2, 0, 3, 1 ], [ 0, 0, 0, 0 ], [ 2, 1, 3, 0 ],
			[ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ],
			[ 2, 0, 1, 3 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 3, 0, 1, 2 ], [ 3, 0, 2, 1 ], [ 0, 0, 0, 0 ], [ 3, 1, 2, 0 ],
			[ 2, 1, 0, 3 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 3, 1, 0, 2 ], [ 0, 0, 0, 0 ], [ 3, 2, 0, 1 ], [ 3, 2, 1, 0 ]];

	}

	/**
	 * A 2D simplex noise method.
	 *
	 * @param {number} xin - The x coordinate.
	 * @param {number} yin - The y coordinate.
	 * @return {number} The noise value.
	 */
	noise( xin, yin ) {

		let n0; // Noise contributions from the three corners
		let n1;
		let n2;
		// Skew the input space to determine which simplex cell we're in
		const F2 = 0.5 * ( Math.sqrt( 3.0 ) - 1.0 );
		const s = ( xin + yin ) * F2; // Hairy factor for 2D
		const i = Math.floor( xin + s );
		const j = Math.floor( yin + s );
		const G2 = ( 3.0 - Math.sqrt( 3.0 ) ) / 6.0;
		const t = ( i + j ) * G2;
		const X0 = i - t; // Unskew the cell origin back to (x,y) space
		const Y0 = j - t;
		const x0 = xin - X0; // The x,y distances from the cell origin
		const y0 = yin - Y0;

		// For the 2D case, the simplex shape is an equilateral triangle.
		// Determine which simplex we are in.
		let i1; // Offsets for second (middle) corner of simplex in (i,j) coords

		let j1;
		if ( x0 > y0 ) {

			i1 = 1; j1 = 0;

			// lower triangle, XY order: (0,0)->(1,0)->(1,1)

		}	else {

			i1 = 0; j1 = 1;

		} // upper triangle, YX order: (0,0)->(0,1)->(1,1)

		// A step of (1,0) in (i,j) means a step of (1-c,-c) in (x,y), and
		// a step of (0,1) in (i,j) means a step of (-c,1-c) in (x,y), where
		// c = (3-sqrt(3))/6
		const x1 = x0 - i1 + G2; // Offsets for middle corner in (x,y) unskewed coords
		const y1 = y0 - j1 + G2;
		const x2 = x0 - 1.0 + 2.0 * G2; // Offsets for last corner in (x,y) unskewed coords
		const y2 = y0 - 1.0 + 2.0 * G2;
		// Work out the hashed gradient indices of the three simplex corners
		const ii = i & 255;
		const jj = j & 255;
		const gi0 = this.perm[ ii + this.perm[ jj ] ] % 12;
		const gi1 = this.perm[ ii + i1 + this.perm[ jj + j1 ] ] % 12;
		const gi2 = this.perm[ ii + 1 + this.perm[ jj + 1 ] ] % 12;
		// Calculate the contribution from the three corners
		let t0 = 0.5 - x0 * x0 - y0 * y0;
		if ( t0 < 0 ) n0 = 0.0;
		else {

			t0 *= t0;
			n0 = t0 * t0 * this._dot( this.grad3[ gi0 ], x0, y0 ); // (x,y) of grad3 used for 2D gradient

		}

		let t1 = 0.5 - x1 * x1 - y1 * y1;
		if ( t1 < 0 ) n1 = 0.0;
		else {

			t1 *= t1;
			n1 = t1 * t1 * this._dot( this.grad3[ gi1 ], x1, y1 );

		}

		let t2 = 0.5 - x2 * x2 - y2 * y2;
		if ( t2 < 0 ) n2 = 0.0;
		else {

			t2 *= t2;
			n2 = t2 * t2 * this._dot( this.grad3[ gi2 ], x2, y2 );

		}

		// Add contributions from each corner to get the final noise value.
		// The result is scaled to return values in the interval [-1,1].
		return 70.0 * ( n0 + n1 + n2 );

	}

	/**
	 * A 3D simplex noise method.
	 *
	 * @param {number} xin - The x coordinate.
	 * @param {number} yin - The y coordinate.
	 * @param {number} zin - The z coordinate.
	 * @return {number} The noise value.
	 */
	noise3d( xin, yin, zin ) {

		let n0; // Noise contributions from the four corners
		let n1;
		let n2;
		let n3;
		// Skew the input space to determine which simplex cell we're in
		const F3 = 1.0 / 3.0;
		const s = ( xin + yin + zin ) * F3; // Very nice and simple skew factor for 3D
		const i = Math.floor( xin + s );
		const j = Math.floor( yin + s );
		const k = Math.floor( zin + s );
		const G3 = 1.0 / 6.0; // Very nice and simple unskew factor, too
		const t = ( i + j + k ) * G3;
		const X0 = i - t; // Unskew the cell origin back to (x,y,z) space
		const Y0 = j - t;
		const Z0 = k - t;
		const x0 = xin - X0; // The x,y,z distances from the cell origin
		const y0 = yin - Y0;
		const z0 = zin - Z0;

		// For the 3D case, the simplex shape is a slightly irregular tetrahedron.
		// Determine which simplex we are in.
		let i1; // Offsets for second corner of simplex in (i,j,k) coords

		let j1;
		let k1;
		let i2; // Offsets for third corner of simplex in (i,j,k) coords
		let j2;
		let k2;
		if ( x0 >= y0 ) {

			if ( y0 >= z0 ) {

				i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0;

				// X Y Z order

			} else if ( x0 >= z0 ) {

				i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1;

				// X Z Y order

			} else {

				i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1;

			} // Z X Y order

		} else { // x0<y0

			if ( y0 < z0 ) {

				i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1;

				// Z Y X order

			} else if ( x0 < z0 ) {

				i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1;

				// Y Z X order

			} else {

				i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0;

			} // Y X Z order

		}

		// A step of (1,0,0) in (i,j,k) means a step of (1-c,-c,-c) in (x,y,z),
		// a step of (0,1,0) in (i,j,k) means a step of (-c,1-c,-c) in (x,y,z), and
		// a step of (0,0,1) in (i,j,k) means a step of (-c,-c,1-c) in (x,y,z), where
		// c = 1/6.
		const x1 = x0 - i1 + G3; // Offsets for second corner in (x,y,z) coords
		const y1 = y0 - j1 + G3;
		const z1 = z0 - k1 + G3;
		const x2 = x0 - i2 + 2.0 * G3; // Offsets for third corner in (x,y,z) coords
		const y2 = y0 - j2 + 2.0 * G3;
		const z2 = z0 - k2 + 2.0 * G3;
		const x3 = x0 - 1.0 + 3.0 * G3; // Offsets for last corner in (x,y,z) coords
		const y3 = y0 - 1.0 + 3.0 * G3;
		const z3 = z0 - 1.0 + 3.0 * G3;
		// Work out the hashed gradient indices of the four simplex corners
		const ii = i & 255;
		const jj = j & 255;
		const kk = k & 255;
		const gi0 = this.perm[ ii + this.perm[ jj + this.perm[ kk ] ] ] % 12;
		const gi1 = this.perm[ ii + i1 + this.perm[ jj + j1 + this.perm[ kk + k1 ] ] ] % 12;
		const gi2 = this.perm[ ii + i2 + this.perm[ jj + j2 + this.perm[ kk + k2 ] ] ] % 12;
		const gi3 = this.perm[ ii + 1 + this.perm[ jj + 1 + this.perm[ kk + 1 ] ] ] % 12;
		// Calculate the contribution from the four corners
		let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
		if ( t0 < 0 ) n0 = 0.0;
		else {

			t0 *= t0;
			n0 = t0 * t0 * this._dot3( this.grad3[ gi0 ], x0, y0, z0 );

		}

		let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
		if ( t1 < 0 ) n1 = 0.0;
		else {

			t1 *= t1;
			n1 = t1 * t1 * this._dot3( this.grad3[ gi1 ], x1, y1, z1 );

		}

		let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
		if ( t2 < 0 ) n2 = 0.0;
		else {

			t2 *= t2;
			n2 = t2 * t2 * this._dot3( this.grad3[ gi2 ], x2, y2, z2 );

		}

		let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
		if ( t3 < 0 ) n3 = 0.0;
		else {

			t3 *= t3;
			n3 = t3 * t3 * this._dot3( this.grad3[ gi3 ], x3, y3, z3 );

		}

		// Add contributions from each corner to get the final noise value.
		// The result is scaled to stay just inside [-1,1]
		return 32.0 * ( n0 + n1 + n2 + n3 );

	}

	/**
	 * A 4D simplex noise method.
	 *
	 * @param {number} x - The x coordinate.
	 * @param {number} y - The y coordinate.
	 * @param {number} z - The z coordinate.
	 * @param {number} w - The w coordinate.
	 * @return {number} The noise value.
	 */
	noise4d( x, y, z, w ) {

		// For faster and easier lookups
		const grad4 = this.grad4;
		const simplex = this.simplex;
		const perm = this.perm;

		// The skewing and unskewing factors are hairy again for the 4D case
		const F4 = ( Math.sqrt( 5.0 ) - 1.0 ) / 4.0;
		const G4 = ( 5.0 - Math.sqrt( 5.0 ) ) / 20.0;
		let n0; // Noise contributions from the five corners
		let n1;
		let n2;
		let n3;
		let n4;
		// Skew the (x,y,z,w) space to determine which cell of 24 simplices we're in
		const s = ( x + y + z + w ) * F4; // Factor for 4D skewing
		const i = Math.floor( x + s );
		const j = Math.floor( y + s );
		const k = Math.floor( z + s );
		const l = Math.floor( w + s );
		const t = ( i + j + k + l ) * G4; // Factor for 4D unskewing
		const X0 = i - t; // Unskew the cell origin back to (x,y,z,w) space
		const Y0 = j - t;
		const Z0 = k - t;
		const W0 = l - t;
		const x0 = x - X0; // The x,y,z,w distances from the cell origin
		const y0 = y - Y0;
		const z0 = z - Z0;
		const w0 = w - W0;

		// For the 4D case, the simplex is a 4D shape I won't even try to describe.
		// To find out which of the 24 possible simplices we're in, we need to
		// determine the magnitude ordering of x0, y0, z0 and w0.
		// The method below is a good way of finding the ordering of x,y,z,w and
		// then find the correct traversal order for the simplex we’re in.
		// First, six pair-wise comparisons are performed between each possible pair
		// of the four coordinates, and the results are used to add up binary bits
		// for an integer index.
		const c1 = ( x0 > y0 ) ? 32 : 0;
		const c2 = ( x0 > z0 ) ? 16 : 0;
		const c3 = ( y0 > z0 ) ? 8 : 0;
		const c4 = ( x0 > w0 ) ? 4 : 0;
		const c5 = ( y0 > w0 ) ? 2 : 0;
		const c6 = ( z0 > w0 ) ? 1 : 0;
		const c = c1 + c2 + c3 + c4 + c5 + c6;

		// simplex[c] is a 4-vector with the numbers 0, 1, 2 and 3 in some order.
		// Many values of c will never occur, since e.g. x>y>z>w makes x<z, y<w and x<w
		// impossible. Only the 24 indices which have non-zero entries make any sense.
		// We use a thresholding to set the coordinates in turn from the largest magnitude.
		// The number 3 in the "simplex" array is at the position of the largest coordinate.
		const i1 = simplex[ c ][ 0 ] >= 3 ? 1 : 0;
		const j1 = simplex[ c ][ 1 ] >= 3 ? 1 : 0;
		const k1 = simplex[ c ][ 2 ] >= 3 ? 1 : 0;
		const l1 = simplex[ c ][ 3 ] >= 3 ? 1 : 0;
		// The number 2 in the "simplex" array is at the second largest coordinate.
		const i2 = simplex[ c ][ 0 ] >= 2 ? 1 : 0;
		const j2 = simplex[ c ][ 1 ] >= 2 ? 1 : 0;
		const k2 = simplex[ c ][ 2 ] >= 2 ? 1 : 0;
		const l2 = simplex[ c ][ 3 ] >= 2 ? 1 : 0;
		// The number 1 in the "simplex" array is at the second smallest coordinate.
		const i3 = simplex[ c ][ 0 ] >= 1 ? 1 : 0;
		const j3 = simplex[ c ][ 1 ] >= 1 ? 1 : 0;
		const k3 = simplex[ c ][ 2 ] >= 1 ? 1 : 0;
		const l3 = simplex[ c ][ 3 ] >= 1 ? 1 : 0;
		// The fifth corner has all coordinate offsets = 1, so no need to look that up.
		const x1 = x0 - i1 + G4; // Offsets for second corner in (x,y,z,w) coords
		const y1 = y0 - j1 + G4;
		const z1 = z0 - k1 + G4;
		const w1 = w0 - l1 + G4;
		const x2 = x0 - i2 + 2.0 * G4; // Offsets for third corner in (x,y,z,w) coords
		const y2 = y0 - j2 + 2.0 * G4;
		const z2 = z0 - k2 + 2.0 * G4;
		const w2 = w0 - l2 + 2.0 * G4;
		const x3 = x0 - i3 + 3.0 * G4; // Offsets for fourth corner in (x,y,z,w) coords
		const y3 = y0 - j3 + 3.0 * G4;
		const z3 = z0 - k3 + 3.0 * G4;
		const w3 = w0 - l3 + 3.0 * G4;
		const x4 = x0 - 1.0 + 4.0 * G4; // Offsets for last corner in (x,y,z,w) coords
		const y4 = y0 - 1.0 + 4.0 * G4;
		const z4 = z0 - 1.0 + 4.0 * G4;
		const w4 = w0 - 1.0 + 4.0 * G4;
		// Work out the hashed gradient indices of the five simplex corners
		const ii = i & 255;
		const jj = j & 255;
		const kk = k & 255;
		const ll = l & 255;
		const gi0 = perm[ ii + perm[ jj + perm[ kk + perm[ ll ] ] ] ] % 32;
		const gi1 = perm[ ii + i1 + perm[ jj + j1 + perm[ kk + k1 + perm[ ll + l1 ] ] ] ] % 32;
		const gi2 = perm[ ii + i2 + perm[ jj + j2 + perm[ kk + k2 + perm[ ll + l2 ] ] ] ] % 32;
		const gi3 = perm[ ii + i3 + perm[ jj + j3 + perm[ kk + k3 + perm[ ll + l3 ] ] ] ] % 32;
		const gi4 = perm[ ii + 1 + perm[ jj + 1 + perm[ kk + 1 + perm[ ll + 1 ] ] ] ] % 32;
		// Calculate the contribution from the five corners
		let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0 - w0 * w0;
		if ( t0 < 0 ) n0 = 0.0;
		else {

			t0 *= t0;
			n0 = t0 * t0 * this._dot4( grad4[ gi0 ], x0, y0, z0, w0 );

		}

		let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1 - w1 * w1;
		if ( t1 < 0 ) n1 = 0.0;
		else {

			t1 *= t1;
			n1 = t1 * t1 * this._dot4( grad4[ gi1 ], x1, y1, z1, w1 );

		}

		let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2 - w2 * w2;
		if ( t2 < 0 ) n2 = 0.0;
		else {

			t2 *= t2;
			n2 = t2 * t2 * this._dot4( grad4[ gi2 ], x2, y2, z2, w2 );

		}

		let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3 - w3 * w3;
		if ( t3 < 0 ) n3 = 0.0;
		else {

			t3 *= t3;
			n3 = t3 * t3 * this._dot4( grad4[ gi3 ], x3, y3, z3, w3 );

		}

		let t4 = 0.6 - x4 * x4 - y4 * y4 - z4 * z4 - w4 * w4;
		if ( t4 < 0 ) n4 = 0.0;
		else {

			t4 *= t4;
			n4 = t4 * t4 * this._dot4( grad4[ gi4 ], x4, y4, z4, w4 );

		}

		// Sum up and scale the result to cover the range [-1,1]
		return 27.0 * ( n0 + n1 + n2 + n3 + n4 );

	}

	// private

	_dot( g, x, y ) {

		return g[ 0 ] * x + g[ 1 ] * y;

	}

	_dot3( g, x, y, z ) {

		return g[ 0 ] * x + g[ 1 ] * y + g[ 2 ] * z;

	}

	_dot4( g, x, y, z, w ) {

		return g[ 0 ] * x + g[ 1 ] * y + g[ 2 ] * z + g[ 3 ] * w;

	}

}

const {Matrix4: Matrix4$4,Vector2: Vector2$5} = await importShared('three');


/**
 * @module SSAOShader
 * @three_import import { SSAOShader } from 'three/addons/shaders/SSAOShader.js';
 */

/**
 * SSAO shader.
 *
 * References:
 * - {@link http://john-chapman-graphics.blogspot.com/2013/01/ssao-tutorial.html}
 * - {@link https://learnopengl.com/Advanced-Lighting/SSAO}
 * - {@link https://github.com/McNopper/OpenGL/blob/master/Example28/shader/ssao.frag.glsl}
 *
 * @constant
 * @type {ShaderMaterial~Shader}
 */
const SSAOShader = {

	defines: {
		'PERSPECTIVE_CAMERA': 1,
		'KERNEL_SIZE': 32
	},

	uniforms: {

		'tNormal': { value: null },
		'tDepth': { value: null },
		'tNoise': { value: null },
		'kernel': { value: null },
		'cameraNear': { value: null },
		'cameraFar': { value: null },
		'resolution': { value: new Vector2$5() },
		'cameraProjectionMatrix': { value: new Matrix4$4() },
		'cameraInverseProjectionMatrix': { value: new Matrix4$4() },
		'kernelRadius': { value: 8 },
		'minDistance': { value: 0.005 },
		'maxDistance': { value: 0.05 },

	},

	vertexShader: /* glsl */`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,

	fragmentShader: /* glsl */`
		uniform highp sampler2D tNormal;
		uniform highp sampler2D tDepth;
		uniform sampler2D tNoise;

		uniform vec3 kernel[ KERNEL_SIZE ];

		uniform vec2 resolution;

		uniform float cameraNear;
		uniform float cameraFar;
		uniform mat4 cameraProjectionMatrix;
		uniform mat4 cameraInverseProjectionMatrix;

		uniform float kernelRadius;
		uniform float minDistance; // avoid artifacts caused by neighbour fragments with minimal depth difference
		uniform float maxDistance; // avoid the influence of fragments which are too far away

		varying vec2 vUv;

		#include <packing>

		#ifdef USE_REVERSED_DEPTH_BUFFER

			const float depthThreshold = 0.0;

		#else

			const float depthThreshold = 1.0;

		#endif

		float getDepth( const in vec2 screenPosition ) {

			return texture2D( tDepth, screenPosition ).x;

		}

		float getLinearDepth( const in vec2 screenPosition ) {

			#if PERSPECTIVE_CAMERA == 1

				float fragCoordZ = texture2D( tDepth, screenPosition ).x;
				float viewZ = perspectiveDepthToViewZ( fragCoordZ, cameraNear, cameraFar );
				return viewZToOrthographicDepth( viewZ, cameraNear, cameraFar );

			#else

				return texture2D( tDepth, screenPosition ).x;

			#endif

		}

		float getViewZ( const in float depth ) {

			#if PERSPECTIVE_CAMERA == 1

				return perspectiveDepthToViewZ( depth, cameraNear, cameraFar );

			#else

				return orthographicDepthToViewZ( depth, cameraNear, cameraFar );

			#endif

		}

		vec3 getViewPosition( const in vec2 screenPosition, const in float depth, const in float viewZ ) {

			float clipW = cameraProjectionMatrix[2][3] * viewZ + cameraProjectionMatrix[3][3];

			vec4 clipPosition = vec4( ( vec3( screenPosition, depth ) - 0.5 ) * 2.0, 1.0 );

			clipPosition *= clipW; // unprojection.

			return ( cameraInverseProjectionMatrix * clipPosition ).xyz;

		}

		vec3 getViewNormal( const in vec2 screenPosition ) {

			return unpackRGBToNormal( texture2D( tNormal, screenPosition ).xyz );

		}

		void main() {

			float depth = getDepth( vUv );

			if ( depth == depthThreshold ) {

				gl_FragColor = vec4( 1.0 ); // don't influence background

			} else {

				float viewZ = getViewZ( depth );

				vec3 viewPosition = getViewPosition( vUv, depth, viewZ );
				vec3 viewNormal = getViewNormal( vUv );

				vec2 noiseScale = vec2( resolution.x / 4.0, resolution.y / 4.0 );
				vec3 random = vec3( texture2D( tNoise, vUv * noiseScale ).r );

				// compute matrix used to reorient a kernel vector

				vec3 tangent = normalize( random - viewNormal * dot( random, viewNormal ) );
				vec3 bitangent = cross( viewNormal, tangent );
				mat3 kernelMatrix = mat3( tangent, bitangent, viewNormal );

				float occlusion = 0.0;

				for ( int i = 0; i < KERNEL_SIZE; i ++ ) {

					vec3 sampleVector = kernelMatrix * kernel[ i ]; // reorient sample vector in view space
					vec3 samplePoint = viewPosition + ( sampleVector * kernelRadius ); // calculate sample point

					vec4 samplePointNDC = cameraProjectionMatrix * vec4( samplePoint, 1.0 ); // project point and calculate NDC
					samplePointNDC /= samplePointNDC.w;

					vec2 samplePointUv = samplePointNDC.xy * 0.5 + 0.5; // compute uv coordinates

					float realDepth = getLinearDepth( samplePointUv ); // get linear depth from depth texture
					float sampleDepth = viewZToOrthographicDepth( samplePoint.z, cameraNear, cameraFar ); // compute linear depth of the sample view Z value
					float delta = sampleDepth - realDepth;

					if ( delta > minDistance && delta < maxDistance ) { // if fragment is before sample point, increase occlusion

						occlusion += 1.0;

					}

				}

				occlusion = clamp( occlusion / float( KERNEL_SIZE ), 0.0, 1.0 );

				gl_FragColor = vec4( vec3( 1.0 - occlusion ), 1.0 );

			}

		}`

};

/**
 * SSAO depth shader.
 *
 * @constant
 * @type {ShaderMaterial~Shader}
 */
const SSAODepthShader = {

	defines: {
		'PERSPECTIVE_CAMERA': 1
	},

	uniforms: {

		'tDepth': { value: null },
		'cameraNear': { value: null },
		'cameraFar': { value: null },

	},

	vertexShader:

		`varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,

	fragmentShader:

		`uniform sampler2D tDepth;

		uniform float cameraNear;
		uniform float cameraFar;

		varying vec2 vUv;

		#include <packing>

		float getLinearDepth( const in vec2 screenPosition ) {

			#if PERSPECTIVE_CAMERA == 1

				float fragCoordZ = texture2D( tDepth, screenPosition ).x;
				float viewZ = perspectiveDepthToViewZ( fragCoordZ, cameraNear, cameraFar );
				return viewZToOrthographicDepth( viewZ, cameraNear, cameraFar );

			#else

				return texture2D( tDepth, screenPosition ).x;

			#endif

		}

		void main() {

			float depth = getLinearDepth( vUv );
			gl_FragColor = vec4( vec3( 1.0 - depth ), 1.0 );

		}`

};

/**
 * SSAO blur shader.
 *
 * @constant
 * @type {Object}
 */
const SSAOBlurShader = {

	uniforms: {

		'tDiffuse': { value: null },
		'resolution': { value: new Vector2$5() }

	},

	vertexShader:

		`varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,

	fragmentShader:

		`uniform sampler2D tDiffuse;

		uniform vec2 resolution;

		varying vec2 vUv;

		void main() {

			vec2 texelSize = ( 1.0 / resolution );
			float result = 0.0;

			for ( int i = - 2; i <= 2; i ++ ) {

				for ( int j = - 2; j <= 2; j ++ ) {

					vec2 offset = ( vec2( float( i ), float( j ) ) ) * texelSize;
					result += texture2D( tDiffuse, vUv + offset ).r;

				}

			}

			gl_FragColor = vec4( vec3( result / ( 5.0 * 5.0 ) ), 1.0 );

		}`

};

const {AddEquation,Color: Color$8,CustomBlending,DataTexture,DepthTexture,DstAlphaFactor,DstColorFactor,FloatType: FloatType$2,HalfFloatType: HalfFloatType$5,MathUtils,MeshNormalMaterial,NearestFilter: NearestFilter$1,NoBlending,RedFormat,DepthStencilFormat,UnsignedInt248Type,RepeatWrapping: RepeatWrapping$2,ShaderMaterial: ShaderMaterial$5,UniformsUtils: UniformsUtils$3,Vector3: Vector3$6,WebGLRenderTarget: WebGLRenderTarget$3,ZeroFactor} = await importShared('three');

/**
 * A pass for a basic SSAO effect.
 *
 * {@link SAOPass} and {@link GTAPass} produce a more advanced AO but are also
 * more expensive.
 *
 * ```js
 * const ssaoPass = new SSAOPass( scene, camera, width, height );
 * composer.addPass( ssaoPass );
 * ```
 *
 * @augments Pass
 * @three_import import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
 */
class SSAOPass extends Pass {

	/**
	 * Constructs a new SSAO pass.
	 *
	 * @param {Scene} scene - The scene to compute the AO for.
	 * @param {Camera} camera - The camera.
	 * @param {number} [width=512] - The width of the effect.
	 * @param {number} [height=512] - The height of the effect.
	 * @param {number} [kernelSize=32] - The kernel size.
	 */
	constructor( scene, camera, width = 512, height = 512, kernelSize = 32 ) {

		super();

		/**
		 * The width of the effect.
		 *
		 * @type {number}
		 * @default 512
		 */
		this.width = width;

		/**
		 * The height of the effect.
		 *
		 * @type {number}
		 * @default 512
		 */
		this.height = height;

		/**
		 * Overwritten to perform a clear operation by default.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.clear = true;

		/**
		 * Overwritten to disable the swap.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.needsSwap = false;

		/**
		 * The camera.
		 *
		 * @type {Camera}
		 */
		this.camera = camera;

		/**
		 * The scene to render the AO for.
		 *
		 * @type {Scene}
		 */
		this.scene = scene;

		/**
		 * The kernel radius controls how wide the
		 * AO spreads.
		 *
		 * @type {number}
		 * @default 8
		 */
		this.kernelRadius = 8;
		this.kernel = [];
		this.noiseTexture = null;

		/**
		 * The output configuration.
		 *
		 * @type {number}
		 * @default 0
		 */
		this.output = 0;

		/**
		 * Defines the minimum distance that should be
		 * affected by the AO.
		 *
		 * @type {number}
		 * @default 0.005
		 */
		this.minDistance = 0.005;

		/**
		 * Defines the maximum distance that should be
		 * affected by the AO.
		 *
		 * @type {number}
		 * @default 0.1
		 */
		this.maxDistance = 0.1;

		this._visibilityCache = [];

		//

		this._generateSampleKernel( kernelSize );
		this._generateRandomKernelRotations();

		// depth texture

		const depthTexture = new DepthTexture();
		depthTexture.format = DepthStencilFormat;
		depthTexture.type = UnsignedInt248Type;

		// normal render target with depth buffer

		this.normalRenderTarget = new WebGLRenderTarget$3( this.width, this.height, {
			minFilter: NearestFilter$1,
			magFilter: NearestFilter$1,
			type: HalfFloatType$5,
			depthTexture: depthTexture
		} );

		// ssao render target

		this.ssaoRenderTarget = new WebGLRenderTarget$3( this.width, this.height, { type: HalfFloatType$5, depthBuffer: false } );

		this.blurRenderTarget = this.ssaoRenderTarget.clone();

		// ssao material

		this.ssaoMaterial = new ShaderMaterial$5( {
			defines: Object.assign( {}, SSAOShader.defines ),
			uniforms: UniformsUtils$3.clone( SSAOShader.uniforms ),
			vertexShader: SSAOShader.vertexShader,
			fragmentShader: SSAOShader.fragmentShader,
			blending: NoBlending
		} );

		this.ssaoMaterial.defines[ 'KERNEL_SIZE' ] = kernelSize;

		this.ssaoMaterial.uniforms[ 'tNormal' ].value = this.normalRenderTarget.texture;
		this.ssaoMaterial.uniforms[ 'tDepth' ].value = this.normalRenderTarget.depthTexture;
		this.ssaoMaterial.uniforms[ 'tNoise' ].value = this.noiseTexture;
		this.ssaoMaterial.uniforms[ 'kernel' ].value = this.kernel;
		this.ssaoMaterial.uniforms[ 'cameraNear' ].value = this.camera.near;
		this.ssaoMaterial.uniforms[ 'cameraFar' ].value = this.camera.far;
		this.ssaoMaterial.uniforms[ 'resolution' ].value.set( this.width, this.height );
		this.ssaoMaterial.uniforms[ 'cameraProjectionMatrix' ].value.copy( this.camera.projectionMatrix );
		this.ssaoMaterial.uniforms[ 'cameraInverseProjectionMatrix' ].value.copy( this.camera.projectionMatrixInverse );

		// normal material

		this.normalMaterial = new MeshNormalMaterial();
		this.normalMaterial.blending = NoBlending;

		// blur material

		this.blurMaterial = new ShaderMaterial$5( {
			defines: Object.assign( {}, SSAOBlurShader.defines ),
			uniforms: UniformsUtils$3.clone( SSAOBlurShader.uniforms ),
			vertexShader: SSAOBlurShader.vertexShader,
			fragmentShader: SSAOBlurShader.fragmentShader
		} );
		this.blurMaterial.uniforms[ 'tDiffuse' ].value = this.ssaoRenderTarget.texture;
		this.blurMaterial.uniforms[ 'resolution' ].value.set( this.width, this.height );

		// material for rendering the depth

		this.depthRenderMaterial = new ShaderMaterial$5( {
			defines: Object.assign( {}, SSAODepthShader.defines ),
			uniforms: UniformsUtils$3.clone( SSAODepthShader.uniforms ),
			vertexShader: SSAODepthShader.vertexShader,
			fragmentShader: SSAODepthShader.fragmentShader,
			blending: NoBlending
		} );
		this.depthRenderMaterial.uniforms[ 'tDepth' ].value = this.normalRenderTarget.depthTexture;
		this.depthRenderMaterial.uniforms[ 'cameraNear' ].value = this.camera.near;
		this.depthRenderMaterial.uniforms[ 'cameraFar' ].value = this.camera.far;

		// material for rendering the content of a render target

		this.copyMaterial = new ShaderMaterial$5( {
			uniforms: UniformsUtils$3.clone( CopyShader.uniforms ),
			vertexShader: CopyShader.vertexShader,
			fragmentShader: CopyShader.fragmentShader,
			transparent: true,
			depthTest: false,
			depthWrite: false,
			blendSrc: DstColorFactor,
			blendDst: ZeroFactor,
			blendEquation: AddEquation,
			blendSrcAlpha: DstAlphaFactor,
			blendDstAlpha: ZeroFactor,
			blendEquationAlpha: AddEquation
		} );

		// internals

		this._fsQuad = new FullScreenQuad( null );

		this._originalClearColor = new Color$8();

	}

	/**
	 * Frees the GPU-related resources allocated by this instance. Call this
	 * method whenever the pass is no longer used in your app.
	 */
	dispose() {

		// dispose render targets

		this.normalRenderTarget.dispose();
		this.ssaoRenderTarget.dispose();
		this.blurRenderTarget.dispose();

		// dispose materials

		this.normalMaterial.dispose();
		this.blurMaterial.dispose();
		this.copyMaterial.dispose();
		this.depthRenderMaterial.dispose();

		// dispose full screen quad

		this._fsQuad.dispose();

	}

	/**
	 * Performs the SSAO pass.
	 *
	 * @param {WebGLRenderer} renderer - The renderer.
	 * @param {WebGLRenderTarget} writeBuffer - The write buffer. This buffer is intended as the rendering
	 * destination for the pass.
	 * @param {WebGLRenderTarget} readBuffer - The read buffer. The pass can access the result from the
	 * previous pass from this buffer.
	 * @param {number} deltaTime - The delta time in seconds.
	 * @param {boolean} maskActive - Whether masking is active or not.
	 */
	render( renderer, writeBuffer, readBuffer /*, deltaTime, maskActive */ ) {

		// render normals and depth (honor only meshes, points and lines do not contribute to SSAO)

		this._overrideVisibility();
		this._renderOverride( renderer, this.normalMaterial, this.normalRenderTarget, 0x7777ff, 1.0 );
		this._restoreVisibility();

		// render SSAO

		this.ssaoMaterial.uniforms[ 'kernelRadius' ].value = this.kernelRadius;
		this.ssaoMaterial.uniforms[ 'minDistance' ].value = this.minDistance;
		this.ssaoMaterial.uniforms[ 'maxDistance' ].value = this.maxDistance;
		this._renderPass( renderer, this.ssaoMaterial, this.ssaoRenderTarget );

		// render blur

		this._renderPass( renderer, this.blurMaterial, this.blurRenderTarget );

		// output result to screen

		switch ( this.output ) {

			case SSAOPass.OUTPUT.SSAO:

				this.copyMaterial.uniforms[ 'tDiffuse' ].value = this.ssaoRenderTarget.texture;
				this.copyMaterial.blending = NoBlending;
				this._renderPass( renderer, this.copyMaterial, this.renderToScreen ? null : readBuffer );

				break;

			case SSAOPass.OUTPUT.Blur:

				this.copyMaterial.uniforms[ 'tDiffuse' ].value = this.blurRenderTarget.texture;
				this.copyMaterial.blending = NoBlending;
				this._renderPass( renderer, this.copyMaterial, this.renderToScreen ? null : readBuffer );

				break;

			case SSAOPass.OUTPUT.Depth:

				this._renderPass( renderer, this.depthRenderMaterial, this.renderToScreen ? null : readBuffer );

				break;

			case SSAOPass.OUTPUT.Normal:

				this.copyMaterial.uniforms[ 'tDiffuse' ].value = this.normalRenderTarget.texture;
				this.copyMaterial.blending = NoBlending;
				this._renderPass( renderer, this.copyMaterial, this.renderToScreen ? null : readBuffer );

				break;

			case SSAOPass.OUTPUT.Default:

				this.copyMaterial.uniforms[ 'tDiffuse' ].value = this.blurRenderTarget.texture;
				this.copyMaterial.blending = CustomBlending;
				this._renderPass( renderer, this.copyMaterial, this.renderToScreen ? null : readBuffer );

				break;

			default:
				console.warn( 'THREE.SSAOPass: Unknown output type.' );

		}

	}

	/**
	 * Sets the size of the pass.
	 *
	 * @param {number} width - The width to set.
	 * @param {number} height - The height to set.
	 */
	setSize( width, height ) {

		this.width = width;
		this.height = height;

		this.ssaoRenderTarget.setSize( width, height );
		this.normalRenderTarget.setSize( width, height );
		this.blurRenderTarget.setSize( width, height );

		this.ssaoMaterial.uniforms[ 'resolution' ].value.set( width, height );
		this.ssaoMaterial.uniforms[ 'cameraProjectionMatrix' ].value.copy( this.camera.projectionMatrix );
		this.ssaoMaterial.uniforms[ 'cameraInverseProjectionMatrix' ].value.copy( this.camera.projectionMatrixInverse );

		this.blurMaterial.uniforms[ 'resolution' ].value.set( width, height );

	}

	// internals

	_renderPass( renderer, passMaterial, renderTarget, clearColor, clearAlpha ) {

		// save original state
		renderer.getClearColor( this._originalClearColor );
		const originalClearAlpha = renderer.getClearAlpha();
		const originalAutoClear = renderer.autoClear;

		renderer.setRenderTarget( renderTarget );

		// setup pass state
		renderer.autoClear = false;
		if ( ( clearColor !== undefined ) && ( clearColor !== null ) ) {

			renderer.setClearColor( clearColor );
			renderer.setClearAlpha( clearAlpha || 0.0 );
			renderer.clear();

		}

		this._fsQuad.material = passMaterial;
		this._fsQuad.render( renderer );

		// restore original state
		renderer.autoClear = originalAutoClear;
		renderer.setClearColor( this._originalClearColor );
		renderer.setClearAlpha( originalClearAlpha );

	}

	_renderOverride( renderer, overrideMaterial, renderTarget, clearColor, clearAlpha ) {

		renderer.getClearColor( this._originalClearColor );
		const originalClearAlpha = renderer.getClearAlpha();
		const originalAutoClear = renderer.autoClear;

		renderer.setRenderTarget( renderTarget );
		renderer.autoClear = false;

		clearColor = overrideMaterial.clearColor || clearColor;
		clearAlpha = overrideMaterial.clearAlpha || clearAlpha;

		if ( ( clearColor !== undefined ) && ( clearColor !== null ) ) {

			renderer.setClearColor( clearColor );
			renderer.setClearAlpha( clearAlpha || 0.0 );
			renderer.clear();

		}

		this.scene.overrideMaterial = overrideMaterial;
		renderer.render( this.scene, this.camera );
		this.scene.overrideMaterial = null;

		// restore original state

		renderer.autoClear = originalAutoClear;
		renderer.setClearColor( this._originalClearColor );
		renderer.setClearAlpha( originalClearAlpha );

	}

	_generateSampleKernel( kernelSize ) {

		const kernel = this.kernel;

		for ( let i = 0; i < kernelSize; i ++ ) {

			const sample = new Vector3$6();
			sample.x = ( Math.random() * 2 ) - 1;
			sample.y = ( Math.random() * 2 ) - 1;
			sample.z = Math.random();

			sample.normalize();

			let scale = i / kernelSize;
			scale = MathUtils.lerp( 0.1, 1, scale * scale );
			sample.multiplyScalar( scale );

			kernel.push( sample );

		}

	}

	_generateRandomKernelRotations() {

		const width = 4, height = 4;

		const simplex = new SimplexNoise();

		const size = width * height;
		const data = new Float32Array( size );

		for ( let i = 0; i < size; i ++ ) {

			const x = ( Math.random() * 2 ) - 1;
			const y = ( Math.random() * 2 ) - 1;
			const z = 0;

			data[ i ] = simplex.noise3d( x, y, z );

		}

		this.noiseTexture = new DataTexture( data, width, height, RedFormat, FloatType$2 );
		this.noiseTexture.wrapS = RepeatWrapping$2;
		this.noiseTexture.wrapT = RepeatWrapping$2;
		this.noiseTexture.needsUpdate = true;

	}

	_overrideVisibility() {

		const scene = this.scene;
		const cache = this._visibilityCache;

		scene.traverse( function ( object ) {

			if ( ( object.isPoints || object.isLine || object.isLine2 ) && object.visible ) {

				object.visible = false;
				cache.push( object );

			}

		} );

	}

	_restoreVisibility() {

		const cache = this._visibilityCache;

		for ( let i = 0; i < cache.length; i ++ ) {

			cache[ i ].visible = true;

		}

		cache.length = 0;

	}

}

SSAOPass.OUTPUT = {
	'Default': 0,
	'SSAO': 1,
	'Blur': 2,
	'Depth': 3,
	'Normal': 4
};

const {Color: Color$7} = await importShared('three');


/**
 * @module LuminosityHighPassShader
 * @three_import import { LuminosityHighPassShader } from 'three/addons/shaders/LuminosityHighPassShader.js';
 */

/**
 * Luminosity high pass shader.
 *
 * @constant
 * @type {ShaderMaterial~Shader}
 */
const LuminosityHighPassShader = {

	uniforms: {

		'tDiffuse': { value: null },
		'luminosityThreshold': { value: 1.0 },
		'smoothWidth': { value: 1.0 },
		'defaultColor': { value: new Color$7( 0x000000 ) },
		'defaultOpacity': { value: 0.0 }

	},

	vertexShader: /* glsl */`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,

	fragmentShader: /* glsl */`

		uniform sampler2D tDiffuse;
		uniform vec3 defaultColor;
		uniform float defaultOpacity;
		uniform float luminosityThreshold;
		uniform float smoothWidth;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );

			float v = luminance( texel.xyz );

			vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );

			float alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );

			gl_FragColor = mix( outputColor, texel, alpha );

		}`

};

const {AdditiveBlending: AdditiveBlending$3,Color: Color$6,HalfFloatType: HalfFloatType$4,MeshBasicMaterial: MeshBasicMaterial$3,ShaderMaterial: ShaderMaterial$4,UniformsUtils: UniformsUtils$2,Vector2: Vector2$4,Vector3: Vector3$5,WebGLRenderTarget: WebGLRenderTarget$2} = await importShared('three');

/**
 * This pass is inspired by the bloom pass of Unreal Engine. It creates a
 * mip map chain of bloom textures and blurs them with different radii. Because
 * of the weighted combination of mips, and because larger blurs are done on
 * higher mips, this effect provides good quality and performance.
 *
 * When using this pass, tone mapping must be enabled in the renderer settings.
 *
 * Reference:
 * - [Bloom in Unreal Engine](https://docs.unrealengine.com/latest/INT/Engine/Rendering/PostProcessEffects/Bloom/)
 *
 * ```js
 * const resolution = new THREE.Vector2( window.innerWidth, window.innerHeight );
 * const bloomPass = new UnrealBloomPass( resolution, 1.5, 0.4, 0.85 );
 * composer.addPass( bloomPass );
 * ```
 *
 * @augments Pass
 * @three_import import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
 */
class UnrealBloomPass extends Pass {

	/**
	 * Constructs a new Unreal Bloom pass.
	 *
	 * @param {Vector2} [resolution] - The effect's resolution.
	 * @param {number} [strength=1] - The Bloom strength.
	 * @param {number} radius - The Bloom radius.
	 * @param {number} threshold - The luminance threshold limits which bright areas contribute to the Bloom effect.
	 */
	constructor( resolution, strength = 1, radius, threshold ) {

		super();

		/**
		 * The Bloom strength.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.strength = strength;

		/**
		 * The Bloom radius. Must be in the range `[0,1]`.
		 *
		 * @type {number}
		 */
		this.radius = radius;

		/**
		 * The luminance threshold limits which bright areas contribute to the Bloom effect.
		 *
		 * @type {number}
		 */
		this.threshold = threshold;

		/**
		 * The effect's resolution.
		 *
		 * @type {Vector2}
		 * @default (256,256)
		 */
		this.resolution = ( resolution !== undefined ) ? new Vector2$4( resolution.x, resolution.y ) : new Vector2$4( 256, 256 );

		/**
		 * The effect's clear color
		 *
		 * @type {Color}
		 * @default (0,0,0)
		 */
		this.clearColor = new Color$6( 0, 0, 0 );

		/**
		 * Overwritten to disable the swap.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.needsSwap = false;

		// internals

		// render targets
		this.renderTargetsHorizontal = [];
		this.renderTargetsVertical = [];
		this.nMips = 5;
		let resx = Math.round( this.resolution.x / 2 );
		let resy = Math.round( this.resolution.y / 2 );

		this.renderTargetBright = new WebGLRenderTarget$2( resx, resy, { type: HalfFloatType$4, depthBuffer: false } );
		this.renderTargetBright.texture.name = 'UnrealBloomPass.bright';
		this.renderTargetBright.texture.generateMipmaps = false;

		for ( let i = 0; i < this.nMips; i ++ ) {

			const renderTargetHorizontal = new WebGLRenderTarget$2( resx, resy, { type: HalfFloatType$4, depthBuffer: false } );

			renderTargetHorizontal.texture.name = 'UnrealBloomPass.h' + i;
			renderTargetHorizontal.texture.generateMipmaps = false;

			this.renderTargetsHorizontal.push( renderTargetHorizontal );

			const renderTargetVertical = new WebGLRenderTarget$2( resx, resy, { type: HalfFloatType$4, depthBuffer: false } );

			renderTargetVertical.texture.name = 'UnrealBloomPass.v' + i;
			renderTargetVertical.texture.generateMipmaps = false;

			this.renderTargetsVertical.push( renderTargetVertical );

			resx = Math.round( resx / 2 );

			resy = Math.round( resy / 2 );

		}

		// luminosity high pass material

		const highPassShader = LuminosityHighPassShader;
		this.highPassUniforms = UniformsUtils$2.clone( highPassShader.uniforms );

		this.highPassUniforms[ 'luminosityThreshold' ].value = threshold;
		this.highPassUniforms[ 'smoothWidth' ].value = 0.01;

		this.materialHighPassFilter = new ShaderMaterial$4( {
			uniforms: this.highPassUniforms,
			vertexShader: highPassShader.vertexShader,
			fragmentShader: highPassShader.fragmentShader
		} );

		// gaussian blur materials

		this.separableBlurMaterials = [];
		// These sizes have been changed to account for the altered coefficients-calculation to avoid blockiness,
		// while retaining the same blur-strength. For details see https://github.com/mrdoob/three.js/pull/31528
		const kernelSizeArray = [ 6, 10, 14, 18, 22 ];
		resx = Math.round( this.resolution.x / 2 );
		resy = Math.round( this.resolution.y / 2 );

		for ( let i = 0; i < this.nMips; i ++ ) {

			this.separableBlurMaterials.push( this._getSeparableBlurMaterial( kernelSizeArray[ i ] ) );

			this.separableBlurMaterials[ i ].uniforms[ 'invSize' ].value = new Vector2$4( 1 / resx, 1 / resy );

			resx = Math.round( resx / 2 );

			resy = Math.round( resy / 2 );

		}

		// composite material

		this.compositeMaterial = this._getCompositeMaterial( this.nMips );
		this.compositeMaterial.uniforms[ 'blurTexture1' ].value = this.renderTargetsVertical[ 0 ].texture;
		this.compositeMaterial.uniforms[ 'blurTexture2' ].value = this.renderTargetsVertical[ 1 ].texture;
		this.compositeMaterial.uniforms[ 'blurTexture3' ].value = this.renderTargetsVertical[ 2 ].texture;
		this.compositeMaterial.uniforms[ 'blurTexture4' ].value = this.renderTargetsVertical[ 3 ].texture;
		this.compositeMaterial.uniforms[ 'blurTexture5' ].value = this.renderTargetsVertical[ 4 ].texture;
		this.compositeMaterial.uniforms[ 'bloomStrength' ].value = strength;
		this.compositeMaterial.uniforms[ 'bloomRadius' ].value = 0.1;

		const bloomFactors = [ 1.0, 0.8, 0.6, 0.4, 0.2 ];
		this.compositeMaterial.uniforms[ 'bloomFactors' ].value = bloomFactors;
		this.bloomTintColors = [ new Vector3$5( 1, 1, 1 ), new Vector3$5( 1, 1, 1 ), new Vector3$5( 1, 1, 1 ), new Vector3$5( 1, 1, 1 ), new Vector3$5( 1, 1, 1 ) ];
		this.compositeMaterial.uniforms[ 'bloomTintColors' ].value = this.bloomTintColors;

		// blend material

		this.copyUniforms = UniformsUtils$2.clone( CopyShader.uniforms );

		this.blendMaterial = new ShaderMaterial$4( {
			uniforms: this.copyUniforms,
			vertexShader: CopyShader.vertexShader,
			fragmentShader: CopyShader.fragmentShader,
			premultipliedAlpha: true,
			blending: AdditiveBlending$3,
			depthTest: false,
			depthWrite: false,
			transparent: true
		} );

		this._oldClearColor = new Color$6();
		this._oldClearAlpha = 1;

		this._basic = new MeshBasicMaterial$3();

		this._fsQuad = new FullScreenQuad( null );

	}

	/**
	 * Frees the GPU-related resources allocated by this instance. Call this
	 * method whenever the pass is no longer used in your app.
	 */
	dispose() {

		for ( let i = 0; i < this.renderTargetsHorizontal.length; i ++ ) {

			this.renderTargetsHorizontal[ i ].dispose();

		}

		for ( let i = 0; i < this.renderTargetsVertical.length; i ++ ) {

			this.renderTargetsVertical[ i ].dispose();

		}

		this.renderTargetBright.dispose();

		//

		for ( let i = 0; i < this.separableBlurMaterials.length; i ++ ) {

			this.separableBlurMaterials[ i ].dispose();

		}

		this.compositeMaterial.dispose();
		this.blendMaterial.dispose();
		this._basic.dispose();

		//

		this._fsQuad.dispose();

	}

	/**
	 * Sets the size of the pass.
	 *
	 * @param {number} width - The width to set.
	 * @param {number} height - The height to set.
	 */
	setSize( width, height ) {

		let resx = Math.round( width / 2 );
		let resy = Math.round( height / 2 );

		this.renderTargetBright.setSize( resx, resy );

		for ( let i = 0; i < this.nMips; i ++ ) {

			this.renderTargetsHorizontal[ i ].setSize( resx, resy );
			this.renderTargetsVertical[ i ].setSize( resx, resy );

			this.separableBlurMaterials[ i ].uniforms[ 'invSize' ].value = new Vector2$4( 1 / resx, 1 / resy );

			resx = Math.round( resx / 2 );
			resy = Math.round( resy / 2 );

		}

	}

	/**
	 * Performs the Bloom pass.
	 *
	 * @param {WebGLRenderer} renderer - The renderer.
	 * @param {WebGLRenderTarget} writeBuffer - The write buffer. This buffer is intended as the rendering
	 * destination for the pass.
	 * @param {WebGLRenderTarget} readBuffer - The read buffer. The pass can access the result from the
	 * previous pass from this buffer.
	 * @param {number} deltaTime - The delta time in seconds.
	 * @param {boolean} maskActive - Whether masking is active or not.
	 */
	render( renderer, writeBuffer, readBuffer, deltaTime, maskActive ) {

		renderer.getClearColor( this._oldClearColor );
		this._oldClearAlpha = renderer.getClearAlpha();
		const oldAutoClear = renderer.autoClear;
		renderer.autoClear = false;

		renderer.setClearColor( this.clearColor, 0 );

		if ( maskActive ) renderer.state.buffers.stencil.setTest( false );

		// Render input to screen

		if ( this.renderToScreen ) {

			this._fsQuad.material = this._basic;
			this._basic.map = readBuffer.texture;

			renderer.setRenderTarget( null );
			renderer.clear();
			this._fsQuad.render( renderer );

		}

		// 1. Extract Bright Areas

		this.highPassUniforms[ 'tDiffuse' ].value = readBuffer.texture;
		this.highPassUniforms[ 'luminosityThreshold' ].value = this.threshold;
		this._fsQuad.material = this.materialHighPassFilter;

		renderer.setRenderTarget( this.renderTargetBright );
		renderer.clear();
		this._fsQuad.render( renderer );

		// 2. Blur All the mips progressively

		let inputRenderTarget = this.renderTargetBright;

		for ( let i = 0; i < this.nMips; i ++ ) {

			this._fsQuad.material = this.separableBlurMaterials[ i ];

			this.separableBlurMaterials[ i ].uniforms[ 'colorTexture' ].value = inputRenderTarget.texture;
			this.separableBlurMaterials[ i ].uniforms[ 'direction' ].value = UnrealBloomPass.BlurDirectionX;
			renderer.setRenderTarget( this.renderTargetsHorizontal[ i ] );
			renderer.clear();
			this._fsQuad.render( renderer );

			this.separableBlurMaterials[ i ].uniforms[ 'colorTexture' ].value = this.renderTargetsHorizontal[ i ].texture;
			this.separableBlurMaterials[ i ].uniforms[ 'direction' ].value = UnrealBloomPass.BlurDirectionY;
			renderer.setRenderTarget( this.renderTargetsVertical[ i ] );
			renderer.clear();
			this._fsQuad.render( renderer );

			inputRenderTarget = this.renderTargetsVertical[ i ];

		}

		// Composite All the mips

		this._fsQuad.material = this.compositeMaterial;
		this.compositeMaterial.uniforms[ 'bloomStrength' ].value = this.strength;
		this.compositeMaterial.uniforms[ 'bloomRadius' ].value = this.radius;
		this.compositeMaterial.uniforms[ 'bloomTintColors' ].value = this.bloomTintColors;

		renderer.setRenderTarget( this.renderTargetsHorizontal[ 0 ] );
		renderer.clear();
		this._fsQuad.render( renderer );

		// Blend it additively over the input texture

		this._fsQuad.material = this.blendMaterial;
		this.copyUniforms[ 'tDiffuse' ].value = this.renderTargetsHorizontal[ 0 ].texture;

		if ( maskActive ) renderer.state.buffers.stencil.setTest( true );

		if ( this.renderToScreen ) {

			renderer.setRenderTarget( null );
			this._fsQuad.render( renderer );

		} else {

			renderer.setRenderTarget( readBuffer );
			this._fsQuad.render( renderer );

		}

		// Restore renderer settings

		renderer.setClearColor( this._oldClearColor, this._oldClearAlpha );
		renderer.autoClear = oldAutoClear;

	}

	// internals

	_getSeparableBlurMaterial( kernelRadius ) {

		const coefficients = [];
		const sigma = kernelRadius / 3;

		for ( let i = 0; i < kernelRadius; i ++ ) {

			coefficients.push( 0.39894 * Math.exp( -0.5 * i * i / ( sigma * sigma ) ) / sigma );

		}

		// merge adjacent taps into single bilinear fetches (linear sampling)

		const offsets = [];
		const weights = [];

		for ( let i = 1; i < kernelRadius; i += 2 ) {

			const wa = coefficients[ i ];
			const wb = ( i + 1 < kernelRadius ) ? coefficients[ i + 1 ] : 0;
			const w = wa + wb;

			offsets.push( ( i * wa + ( i + 1 ) * wb ) / w );
			weights.push( w );

		}

		return new ShaderMaterial$4( {

			defines: {
				'KERNEL_PAIRS': offsets.length
			},

			uniforms: {
				'colorTexture': { value: null },
				'invSize': { value: new Vector2$4( 0.5, 0.5 ) }, // inverse texture size
				'direction': { value: new Vector2$4( 0.5, 0.5 ) },
				'centerWeight': { value: coefficients[ 0 ] },
				'gaussianOffsets': { value: offsets },
				'gaussianWeights': { value: weights }
			},

			vertexShader: /* glsl */`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,

			fragmentShader: /* glsl */`

				#include <common>

				varying vec2 vUv;

				uniform sampler2D colorTexture;
				uniform vec2 invSize;
				uniform vec2 direction;
				uniform float centerWeight;
				uniform float gaussianOffsets[KERNEL_PAIRS];
				uniform float gaussianWeights[KERNEL_PAIRS];

				void main() {

					vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * centerWeight;

					for ( int i = 0; i < KERNEL_PAIRS; i ++ ) {

						vec2 uvOffset = direction * invSize * gaussianOffsets[ i ];
						vec3 sample1 = texture2D( colorTexture, vUv + uvOffset ).rgb;
						vec3 sample2 = texture2D( colorTexture, vUv - uvOffset ).rgb;
						diffuseSum += ( sample1 + sample2 ) * gaussianWeights[ i ];

					}

					gl_FragColor = vec4( diffuseSum, 1.0 );

				}`
		} );

	}

	_getCompositeMaterial( nMips ) {

		return new ShaderMaterial$4( {

			defines: {
				'NUM_MIPS': nMips
			},

			uniforms: {
				'blurTexture1': { value: null },
				'blurTexture2': { value: null },
				'blurTexture3': { value: null },
				'blurTexture4': { value: null },
				'blurTexture5': { value: null },
				'bloomStrength': { value: 1.0 },
				'bloomFactors': { value: null },
				'bloomTintColors': { value: null },
				'bloomRadius': { value: 0.0 }
			},

			vertexShader: /* glsl */`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,

			fragmentShader: /* glsl */`

				varying vec2 vUv;

				uniform sampler2D blurTexture1;
				uniform sampler2D blurTexture2;
				uniform sampler2D blurTexture3;
				uniform sampler2D blurTexture4;
				uniform sampler2D blurTexture5;
				uniform float bloomStrength;
				uniform float bloomRadius;
				uniform float bloomFactors[NUM_MIPS];
				uniform vec3 bloomTintColors[NUM_MIPS];

				float lerpBloomFactor( const in float factor ) {

					float mirrorFactor = 1.2 - factor;
					return mix( factor, mirrorFactor, bloomRadius );

				}

				void main() {

					// 3.0 for backwards compatibility with previous alpha-based intensity
					vec3 bloom = 3.0 * bloomStrength * (
						lerpBloomFactor( bloomFactors[ 0 ] ) * bloomTintColors[ 0 ] * texture2D( blurTexture1, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 1 ] ) * bloomTintColors[ 1 ] * texture2D( blurTexture2, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 2 ] ) * bloomTintColors[ 2 ] * texture2D( blurTexture3, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 3 ] ) * bloomTintColors[ 3 ] * texture2D( blurTexture4, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 4 ] ) * bloomTintColors[ 4 ] * texture2D( blurTexture5, vUv ).rgb
					);

					float bloomAlpha = max( bloom.r, max( bloom.g, bloom.b ) );
					gl_FragColor = vec4( bloom, bloomAlpha );

				}`
		} );

	}

}

UnrealBloomPass.BlurDirectionX = new Vector2$4( 1.0, 0.0 );
UnrealBloomPass.BlurDirectionY = new Vector2$4( 0.0, 1.0 );

const {useFrame: useFrame$2,useThree: useThree$1} = await importShared('@react-three/fiber');

const {useEffect: useEffect$4,useLayoutEffect: useLayoutEffect$2,useMemo: useMemo$3,useRef: useRef$3} = await importShared('react');

const {ACESFilmicToneMapping,HalfFloatType: HalfFloatType$3,NoToneMapping,RGBAFormat: RGBAFormat$1,SRGBColorSpace: SRGBColorSpace$4,Vector2: Vector2$3,WebGLRenderTarget: WebGLRenderTarget$1} = await importShared('three');
const XRIFT_POST_EFFECT_ORDER_IDS = [
    "bloom",
    "grading",
];
const sceneFrameRenderers = new WeakMap();
/** Canvas MSAA does not carry into offscreen targets. Keep the composer's
 * default half-float precision even when its tone mapping is disabled. */
function createSceneRenderTarget(gl, width, height, type = HalfFloatType$3) {
    const context = gl.getContext();
    const supported = context.getInternalformatParameter(context.RENDERBUFFER, type === HalfFloatType$3 ? context.RGBA16F : context.RGBA8, context.SAMPLES);
    const samples = Math.min(4, gl.capabilities.maxSamples, supported?.length ? Math.max(...supported) : 0);
    return new WebGLRenderTarget$1(width, height, {
        type,
        format: RGBAFormat$1,
        depthBuffer: true,
        stencilBuffer: false,
        samples,
    });
}
/**
 * The author's layer order, repaired.
 *
 * A world published before the order existed carries none, and a world
 * published by a newer build can name a layer this runtime does not have, so
 * unknown and duplicated entries are dropped and missing layers appended.
 */
function resolvePostEffectOrder(value) {
    const order = [];
    for (const entry of value ?? []) {
        const id = entry;
        if (!XRIFT_POST_EFFECT_ORDER_IDS.includes(id) || order.includes(id))
            continue;
        order.push(id);
    }
    for (const id of XRIFT_POST_EFFECT_ORDER_IDS) {
        if (!order.includes(id))
            order.push(id);
    }
    return order;
}
/**
 * Grading in linear-ish display space, after tone mapping.
 *
 * Temperature and tint move along the two axes a white balance control uses,
 * so a scene can be warmed without tinting everything a flat orange. Contrast
 * pivots around mid grey rather than black, so deepening it does not simply
 * darken the whole frame.
 */
const XRIFT_COLOR_GRADING_SHADER = {
    vertexShader: `varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `uniform sampler2D tDiffuse;
uniform float uContrast;
uniform float uSaturation;
uniform float uTemperature;
uniform float uTint;
varying vec2 vUv;

void main() {
  vec4 texel = texture2D(tDiffuse, vUv);
  vec3 color = texel.rgb;

  // White balance: warm lifts red and drops blue, tint trades green against
  // magenta. Scaled small so the full range stays usable rather than extreme.
  color.r += uTemperature * 0.10;
  color.b -= uTemperature * 0.10;
  color.g += uTint * -0.10;
  color.r += uTint * 0.05;
  color.b += uTint * 0.05;

  // Contrast around mid grey, so raising it does not just darken the frame.
  color = (color - 0.5) * uContrast + 0.5;

  // Saturation against perceived luminance, so a desaturated frame keeps the
  // brightness relationships it had.
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(luma), color, uSaturation);

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), texel.a);
}`,
};
/**
 * The compositor settings after this viewer's own graph writes.
 *
 * A behavior graph can turn the passes on and off for whoever pressed the
 * button — that is the point of「画質を上げる」— so the authored settings are a
 * starting point rather than the answer. `null` in the bridge means the viewer
 * never touched that field, which is why this merges instead of replacing.
 */
function mergeSceneOverrides(settings, state) {
    if (!state)
        return settings;
    if (state.postprocessing === null &&
        state.bloom === null &&
        state.bloomStrength === null &&
        state.bloomRadius === null &&
        state.bloomThreshold === null &&
        state.ao === null &&
        state.grading === null) {
        return settings;
    }
    return {
        ...settings,
        enabled: state.postprocessing ?? settings.enabled,
        bloom: {
            enabled: state.bloom ?? settings.bloom.enabled,
            strength: state.bloomStrength ?? settings.bloom.strength,
            radius: state.bloomRadius ?? settings.bloom.radius,
            threshold: state.bloomThreshold ?? settings.bloom.threshold,
        },
        ao: { ...settings.ao, enabled: state.ao ?? settings.ao.enabled },
        grading: {
            ...settings.grading,
            enabled: state.grading ?? settings.grading.enabled,
        },
    };
}
function ScenePostprocessing({ settings, effectsEnabled = true, }) {
    const { camera, gl, scene, size } = useThree$1();
    const hdrEnabled = settings.hdr.enabled;
    // A string, so the pipeline is rebuilt when the author reorders the layers
    // but not when a new settings object carries the same order.
    const orderKey = resolvePostEffectOrder(settings.order).join(",");
    /**
     * The composer, built the first frame anything actually needs it.
     *
     * A world whose Scene has post effects off still mounts this component, so a
     * Script or a behavior graph can turn them on for one viewer. Building the
     * HDR target and the SSAO buffer up front would make every such world pay for
     * passes nobody asked for — on exactly the devices this feature exists to
     * protect.
     */
    const buildPipeline = useMemo$3(() => {
        return () => {
            const renderTarget = createSceneRenderTarget(gl, size.width, size.height);
            const composer = new EffectComposer(gl, renderTarget);
            const renderPass = new RenderPass(scene, camera);
            const aoPass = new SSAOPass(scene, camera, size.width, size.height);
            const bloomPass = new UnrealBloomPass(new Vector2$3(size.width, size.height), settings.bloom.strength, settings.bloom.radius, settings.bloom.threshold);
            const gradingPass = new ShaderPass({
                uniforms: {
                    tDiffuse: { value: null },
                    uContrast: { value: 1 },
                    uSaturation: { value: 1 },
                    uTemperature: { value: 0 },
                    uTint: { value: 0 },
                },
                vertexShader: XRIFT_COLOR_GRADING_SHADER.vertexShader,
                fragmentShader: XRIFT_COLOR_GRADING_SHADER.fragmentShader,
            });
            composer.addPass(renderPass);
            // AO first, always: it re-renders the scene into its own buffer instead of
            // reading the previous pass, so a pass placed before it never reaches the
            // frame. Bloom and grading run in the order the author chose — grading
            // last blooms then grades, grading first grades the colours bloom picks up.
            composer.addPass(aoPass);
            for (const id of orderKey.split(",")) {
                composer.addPass(id === "grading" ? gradingPass : bloomPass);
            }
            return { composer, renderPass, aoPass, bloomPass, gradingPass };
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [camera, gl, hdrEnabled, orderKey, scene]);
    const pipelineRef = useRef$3(null);
    /**
     * The settings currently written into the passes.
     *
     * `mergeSceneOverrides` returns the authored object unchanged while no graph
     * has written anything, so identity is enough to skip the reconfigure in the
     * common case — which is every frame of a world nobody has changed.
     */
    const appliedRef = useRef$3(null);
    // A rebuilt factory means the renderer, camera, scene or HDR target changed.
    // Dropping editor quality also releases any previously allocated buffers.
    useEffect$4(() => {
        const previous = pipelineRef.current;
        pipelineRef.current = null;
        appliedRef.current = null;
        previous?.composer.dispose();
    }, [buildPipeline, effectsEnabled]);
    useEffect$4(() => {
        pipelineRef.current?.composer.setSize(size.width, size.height);
    }, [size.height, size.width]);
    // Edited Scene settings are a new object the frame comparison would
    // otherwise accept as already applied.
    useEffect$4(() => {
        appliedRef.current = null;
    }, [settings]);
    // What a graph's toggle flips away from. Only the compositor knows it.
    useEffect$4(() => publishXriftScenePostprocessingBaseline(scene, {
        enabled: settings.enabled,
        bloom: settings.bloom.enabled,
        bloomStrength: settings.bloom.strength,
        bloomRadius: settings.bloom.radius,
        bloomThreshold: settings.bloom.threshold,
        ao: settings.ao.enabled,
        grading: settings.grading.enabled,
    }), [scene, settings]);
    useEffect$4(() => {
        const previousToneMapping = gl.toneMapping;
        const previousExposure = gl.toneMappingExposure;
        const previousOutputColorSpace = gl.outputColorSpace;
        gl.outputColorSpace = SRGBColorSpace$4;
        gl.toneMapping =
            settings.hdr.toneMapping === "none"
                ? NoToneMapping
                : ACESFilmicToneMapping;
        gl.toneMappingExposure = settings.exposure;
        return () => {
            gl.toneMapping = previousToneMapping;
            gl.toneMappingExposure = previousExposure;
            gl.outputColorSpace = previousOutputColorSpace;
        };
    }, [gl, settings.exposure, settings.hdr.toneMapping]);
    /**
     * The passes are configured per frame rather than in an effect, because a
     * graph can change them at any moment and the bridge is not React state. The
     * work is a handful of assignments; building the pipeline stays in `useMemo`.
     */
    const configure = (pipeline, active) => {
        pipeline.bloomPass.enabled = active.enabled && active.bloom.enabled;
        pipeline.bloomPass.threshold = active.bloom.threshold;
        pipeline.bloomPass.strength = active.bloom.strength;
        pipeline.bloomPass.radius = active.bloom.radius;
        pipeline.aoPass.enabled = active.enabled && active.ao.enabled;
        pipeline.aoPass.kernelRadius = active.ao.radius;
        pipeline.aoPass.minDistance = active.ao.minDistance;
        pipeline.aoPass.maxDistance = Math.max(active.ao.maxDistance, active.ao.minDistance + 0.001);
        pipeline.gradingPass.enabled = active.enabled && active.grading.enabled;
        const uniforms = pipeline.gradingPass.uniforms;
        const setGrading = (name, value) => {
            const uniform = uniforms[name];
            if (uniform)
                uniform.value = value;
        };
        setGrading("uContrast", active.grading.contrast);
        setGrading("uSaturation", active.grading.saturation);
        setGrading("uTemperature", active.grading.temperature);
        setGrading("uTint", active.grading.tint);
    };
    useEffect$4(() => () => {
        pipelineRef.current?.composer.dispose();
        pipelineRef.current = null;
    }, []);
    const renderFrame = (frameCamera) => {
        // Re-read every frame: a graph writes into the bridge, not into React
        // state, so nothing re-renders when a viewer turns the passes on.
        const bridge = findXriftSceneRuntimeBridge(scene);
        const active = mergeSceneOverrides(settings, bridge?.read() ?? null);
        if (effectsEnabled && active.enabled && !pipelineRef.current) {
            pipelineRef.current = buildPipeline();
            pipelineRef.current.composer.setSize(size.width, size.height);
            appliedRef.current = null;
        }
        const pipeline = pipelineRef.current;
        if (pipeline && appliedRef.current !== active) {
            appliedRef.current = active;
            configure(pipeline, active);
        }
        if (effectsEnabled && active.enabled && pipeline) {
            if (frameCamera === camera) {
                pipeline.composer.render();
                return;
            }
            const previousRenderCamera = pipeline.renderPass.camera;
            const previousAoCamera = pipeline.aoPass.camera;
            const uniforms = [pipeline.aoPass.ssaoMaterial.uniforms, pipeline.aoPass.depthRenderMaterial.uniforms];
            // SSAOPass caches camera planes/projections independently of its camera.
            // Change and restore those too, so a review camera cannot affect Play or
            // the author's following frame.
            const saved = uniforms.map(values => Object.fromEntries(["cameraNear", "cameraFar", "cameraProjectionMatrix", "cameraInverseProjectionMatrix"].flatMap(key => {
                const uniform = values[key];
                if (!uniform)
                    return [];
                const value = uniform.value;
                return [[key, value?.isMatrix4 ? value.clone() : value]];
            })));
            pipeline.renderPass.camera = frameCamera;
            pipeline.aoPass.camera = frameCamera;
            const planes = frameCamera;
            for (const values of uniforms) {
                if (values.cameraNear)
                    values.cameraNear.value = planes.near;
                if (values.cameraFar)
                    values.cameraFar.value = planes.far;
                if (values.cameraProjectionMatrix)
                    values.cameraProjectionMatrix.value.copy(frameCamera.projectionMatrix);
                if (values.cameraInverseProjectionMatrix)
                    values.cameraInverseProjectionMatrix.value.copy(frameCamera.projectionMatrixInverse);
            }
            try {
                pipeline.composer.render();
            }
            finally {
                pipeline.renderPass.camera = previousRenderCamera;
                pipeline.aoPass.camera = previousAoCamera;
                for (const [index, savedUniforms] of saved.entries()) {
                    const values = uniforms[index];
                    if (!values)
                        continue;
                    for (const [key, value] of Object.entries(savedUniforms)) {
                        const uniform = values[key];
                        if (!uniform)
                            continue;
                        if (value?.isMatrix4)
                            uniform.value.copy(value);
                        else
                            uniform.value = value;
                    }
                }
            }
        }
        else {
            // A positive-priority frame callback takes over R3F's default render
            // loop. Keep the viewport live when postprocessing is disabled instead
            // of leaving the last composited frame on screen.
            gl.render(scene, frameCamera);
        }
    };
    const renderFrameRef = useRef$3(renderFrame);
    renderFrameRef.current = renderFrame;
    useLayoutEffect$2(() => {
        let renderers = sceneFrameRenderers.get(scene);
        if (!renderers) {
            renderers = new WeakMap();
            sceneFrameRenderers.set(scene, renderers);
        }
        const render = (frameCamera) => renderFrameRef.current(frameCamera);
        renderers.set(gl, render);
        return () => { if (renderers.get(gl) === render)
            renderers.delete(gl); };
    }, [gl, scene]);
    useFrame$2(() => renderFrame(camera), 1);
    return null;
}

/** XRift's player already provides the Physics world used by its avatar. */
function resolveXriftRuntimePhysicsMode(setting, projectKind) {
    if (setting === "inherit")
        return "inherit";
    if (setting === false)
        return "off";
    return setting === true || projectKind === "world" ? "local" : "off";
}

const {InstancedMesh: InstancedMesh$1,Material: Material$2,Matrix4: Matrix4$3} = await importShared('three');

/** Shared by Play and both publication formats. Authoring meshes stay attached. */
function createModelInstancing(root, entityIds, entityKey) {
    const eligible = new Set(entityIds);
    let signature = "";
    let originals = [];
    let batches = [];
    const restore = () => {
        for (const mesh of originals)
            mesh.visible = true;
        for (const batch of batches) {
            batch.removeFromParent();
            batch.dispose();
        }
        originals = [];
        batches = [];
    };
    return {
        update() {
            root.updateMatrixWorld(true);
            const inverse = new Matrix4$3().copy(root.matrixWorld).invert();
            const hidden = new Set(originals);
            const candidates = [];
            const materialKeys = new Map();
            const materialKey = (material) => {
                let key = materialKeys.get(material);
                if (key !== undefined)
                    return key;
                // Material.toJSON also serializes texture pixels. Compare render state
                // and shared texture identity without touching image data or the GPU.
                key = JSON.stringify({ ...material, uuid: undefined }, (_key, value) => value?.isTexture ? { texture: value.uuid } : value);
                materialKeys.set(material, key);
                return key;
            };
            root.traverse((object) => {
                const mesh = object;
                if (!mesh.isMesh || mesh.isInstancedMesh ||
                    mesh.isSkinnedMesh ||
                    mesh.morphTargetInfluences || mesh.children.length ||
                    mesh.customDepthMaterial || mesh.customDistanceMaterial ||
                    (!mesh.visible && !hidden.has(mesh)))
                    return;
                let owner;
                for (let parent = mesh; parent && parent !== root; parent = parent.parent) {
                    if (parent !== mesh && !parent.visible)
                        return;
                    owner ?? (owner = parent.userData[entityKey]);
                }
                if (!owner || !eligible.has(owner))
                    return;
                const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                if (materials.some((m) => m.transparent || m.isShaderMaterial ||
                    m.onBeforeCompile !== Material$2.prototype.onBeforeCompile))
                    return;
                const matrix = new Matrix4$3().multiplyMatrices(inverse, mesh.matrixWorld);
                // InstancedMesh cannot render mirrored transforms correctly.
                if (matrix.determinant() <= 0)
                    return;
                // Nearby instances share a culling bound; distant neighborhoods remain separate.
                const cell = [12, 13, 14].map((i) => Math.floor(matrix.elements[i] / 64)).join(",");
                const key = [mesh.geometry.uuid, materials.map(materialKey).join("|"), mesh.castShadow,
                    mesh.receiveShadow, mesh.renderOrder, mesh.layers.mask, mesh.frustumCulled, cell].join(";");
                candidates.push({ mesh, matrix, key });
            });
            const nextSignature = candidates.map(({ mesh, matrix, key }) => `${mesh.uuid}:${key}:${matrix.elements.join(",")}`).join("\n");
            if (signature === nextSignature)
                return;
            signature = nextSignature;
            restore();
            const groups = new Map();
            for (const candidate of candidates) {
                const group = groups.get(candidate.key) ?? [];
                group.push(candidate);
                groups.set(candidate.key, group);
            }
            for (const group of groups.values()) {
                if (group.length < 2)
                    continue;
                const sample = group[0].mesh;
                const batch = new InstancedMesh$1(sample.geometry, sample.material, group.length);
                batch.userData.xriftColliderExclude = true; // Render-only copies; original meshes own collision.
                batch.name = "xrift-model-instances";
                batch.castShadow = sample.castShadow;
                batch.receiveShadow = sample.receiveShadow;
                batch.renderOrder = sample.renderOrder;
                batch.layers.mask = sample.layers.mask;
                batch.frustumCulled = sample.frustumCulled;
                group.forEach(({ mesh, matrix }, index) => {
                    batch.setMatrixAt(index, matrix);
                    mesh.visible = false;
                    originals.push(mesh);
                });
                batch.instanceMatrix.needsUpdate = true;
                batch.computeBoundingBox();
                batch.computeBoundingSphere();
                // Keep entity identity for world raycasts and collision inspection.
                const raycast = batch.raycast.bind(batch);
                batch.raycast = (raycaster, intersections) => {
                    const hits = [];
                    raycast(raycaster, hits);
                    for (const hit of hits) {
                        if (hit.instanceId !== undefined && group[hit.instanceId])
                            hit.object = group[hit.instanceId].mesh;
                        intersections.push(hit);
                    }
                };
                root.add(batch);
                batches.push(batch);
            }
        },
        dispose: restore,
        get batchCount() { return batches.length; },
        get instanceCount() { return originals.length; },
    };
}

const {jsx:_jsx$2} = await importShared('react/jsx-runtime');

const {useEffect: useEffect$3,useRef: useRef$2} = await importShared('react');

const {useFrame: useFrame$1} = await importShared('@react-three/fiber');
function XriftModelInstancing({ entityIds, entityKey = "xriftEntityId", root }) {
    const anchor = useRef$2(null);
    const manager = useRef$2(null);
    const elapsed = useRef$2(0);
    useEffect$3(() => {
        const target = root ?? anchor.current?.parent;
        if (!target || entityIds.length === 0)
            return;
        const current = createModelInstancing(target, entityIds, entityKey);
        manager.current = current;
        // Models/materials can finish loading after the parent Suspense boundary.
        current.update();
        return () => { manager.current = null; current.dispose(); };
    }, [root, entityIds, entityKey]);
    useFrame$1((_, delta) => {
        elapsed.current += delta;
        if (elapsed.current < 0.5)
            return;
        elapsed.current = 0;
        manager.current?.update();
    });
    return _jsx$2("group", { ref: anchor });
}

const __vite_import_meta_env__ = {"BASE_URL": "/"};
const TEXT_FONT_DIRECTORY = "xrift-studio/vendor/text-fonts";
function textFontFileName(font, weight) {
  return `${font.id}-${font.subset}-${weight}-normal.woff`;
}
const AUTOMATIC_TEXT_FONT_ID = "auto";
const TEXT_FONT_CATALOG = [
  japanese("noto-sans-jp", "Noto Sans JP", "標準的なゴシック体", "sans", [400, 700])
];
const CATALOG_BY_ID = new Map(TEXT_FONT_CATALOG.map((font) => [font.id, font]));
const DEFAULT_TEXT_FONT_ID = "noto-sans-jp";
function getTextFontDefinition(fontId) {
  if (!fontId || fontId === AUTOMATIC_TEXT_FONT_ID)
    return void 0;
  return CATALOG_BY_ID.get(fontId);
}
function resolveTextFontWeight(font, requested) {
  const target = Number.isFinite(requested) ? Number(requested) : 400;
  let best = font.weights[0] ?? 400;
  for (const weight of font.weights) {
    if (Math.abs(weight - target) < Math.abs(best - target))
      best = weight;
  }
  return best;
}
function resolveTextFontUrl(fontId, fontWeight, directoryUrl) {
  const font = getTextFontDefinition(fontId) ?? CATALOG_BY_ID.get(DEFAULT_TEXT_FONT_ID);
  const weight = resolveTextFontWeight(font, fontWeight);
  const directory = directoryUrl ?? resolveTextFontDirectoryUrl();
  const withTrailingSlash = directory.endsWith("/") ? directory : `${directory}/`;
  return `${withTrailingSlash}${textFontFileName(font, weight)}`;
}
function resolveTextFontDirectoryUrl(baseUrl) {
  const base = (defaultTextFontBaseUrl()).trim() || "/";
  const baseWithTrailingSlash = base.endsWith("/") ? base : `${base}/`;
  return `${baseWithTrailingSlash}${TEXT_FONT_DIRECTORY}/`;
}
function defaultTextFontBaseUrl() {
  const env = __vite_import_meta_env__;
  return env?.BASE_URL;
}
function japanese(id, label, labelJa, category, weights) {
  return { id, label, labelJa, category, subset: "japanese", weights, license: "OFL-1.1" };
}

/**
 * Text component configuration and plate geometry, with no Three.js import.
 *
 * The authoring layer (SceneDocument, Inspector, compiler) and the renderers
 * describe a Text panel with the same types, so a caption cannot be normalized
 * one way when it is edited and another way when it is drawn. Keeping this file
 * free of `three` is what lets the document layer share it.
 */
const DEFAULT_TEXT_BACKGROUND = {
    mode: "none",
    color: "#0f172a",
    opacity: 0.85,
    paddingX: 0.08,
    paddingY: 0.06,
    fit: "text",
    width: 1,
    height: 0.4,
    offset: 0.005,
    doubleSided: false,
};
/**
 * Size and centre of the background plate in the Text's local space.
 *
 * `blockBounds` is troika's measured `[minX, minY, maxX, maxY]` for the whole
 * text block, already shifted by the anchor. It is `null` before the first sync
 * completes, which is why a text-fitted plate reports no rectangle rather than
 * flashing at some guessed size.
 */
function resolveTextPanelPlate(background, blockBounds, anchorX, anchorY) {
    if (background.mode === "none")
        return null;
    if (background.fit === "fixed") {
        const width = Math.max(0.001, background.width);
        const height = Math.max(0.001, background.height);
        return {
            width,
            height,
            centerX: anchorX === "left" ? width / 2 : anchorX === "right" ? -width / 2 : 0,
            centerY: anchorY === "top" ? -height / 2 : anchorY === "bottom" ? height / 2 : 0,
        };
    }
    if (!blockBounds || blockBounds.length < 4)
        return null;
    const minX = blockBounds[0] ?? 0;
    const minY = blockBounds[1] ?? 0;
    const maxX = blockBounds[2] ?? 0;
    const maxY = blockBounds[3] ?? 0;
    if (![minX, minY, maxX, maxY].every((value) => Number.isFinite(value)))
        return null;
    const width = Math.max(0.001, maxX - minX + background.paddingX * 2);
    const height = Math.max(0.001, maxY - minY + background.paddingY * 2);
    return {
        width,
        height,
        centerX: (minX + maxX) / 2,
        centerY: (minY + maxY) / 2,
    };
}

/**
 * Shared implementation of the Text component's rendering.
 *
 * One Three.js object graph backs every surface that draws Studio text: the
 * editor viewport, Play, the published runtime and the generated Classic
 * source. Keeping the geometry, the plate layout and the font handling here is
 * what stops a wall label from being laid out one way while editing and another
 * way once the world is uploaded.
 *
 * The object is a `Group` of two children:
 *
 *   - a troika SDF `Text`, which stays crisp at any distance, and
 *   - an optional unlit background plate sized from the text's own measured
 *     bounds, so a caption plate fits its caption without anyone typing width
 *     and height by hand.
 */
const {DoubleSide: DoubleSide$4,FrontSide: FrontSide$3,Group: Group$4,Mesh: Mesh$6,MeshBasicMaterial: MeshBasicMaterial$2,PlaneGeometry: PlaneGeometry$2,Shape: Shape$1,ShapeGeometry} = await importShared('three');
/**
 * Han unification means an unqualified CJK run can resolve to a Chinese face,
 * which renders Japanese kanji with the wrong shapes. Studio authors Japanese
 * worlds, so the fallback resolver is told which language it is typesetting.
 */
const TEXT_PANEL_LANG = "ja";
const fontLoadStates = new Map();
const fontLoadRequests = new Map();
/**
 * How long a font read may take before the automatic face is used instead.
 *
 * troika only logs a font it could not read, so nothing else would report one.
 * In practice its loader answers either way — a missing file resolves through
 * its own fallback in about the time a present one takes (measured against a
 * 404 base) — so this is the guard for a read that never answers at all rather
 * than the normal failure path. The wait is long enough that a slow connection
 * is never mistaken for a missing file.
 */
const FONT_LOAD_TIMEOUT_MS = 10000;
/**
 * One character, so the request actually reaches the font.
 *
 * troika short-circuits an empty string before loading anything and reports
 * success, which would be indistinguishable from a font that loaded. Basic
 * Latin is present in every bundled subset, including the Japanese ones.
 */
const FONT_PROBE_CHARACTER = "A";
/**
 * Loads a catalog font through troika before handing its URL to a `Text`.
 *
 * troika logs a failed font read and then never resolves that request, so text
 * assigned an unreachable font simply never appears. The file is bundled rather
 * than downloaded, so this now guards a missing or misplaced copy rather than a
 * blocked CDN: checking first falls back to the automatic Noto face and still
 * shows the words.
 *
 * The check goes through troika's own loader rather than `fetch`. The read is
 * same-origin either way, but a published world is scanned as a bundle, and a
 * `fetch` in the world's own code is reported as `no-network-without-permission`
 * whatever it requests — which would make every world containing Text declare a
 * network permission it does not use. See THIRD_PARTY_ASSETS.md.
 */
function loadTextPanelFont(url) {
    const cached = fontLoadStates.get(url);
    if (cached)
        return Promise.resolve(cached);
    const pending = fontLoadRequests.get(url);
    if (pending)
        return pending;
    const request = new Promise((resolve) => {
        const timer = setTimeout(() => resolve("failed"), FONT_LOAD_TIMEOUT_MS);
        const settle = (state) => {
            clearTimeout(timer);
            resolve(state);
        };
        try {
            preloadFont({ font: url, characters: FONT_PROBE_CHARACTER }, () => settle("loaded"));
        }
        catch {
            settle("failed");
        }
    }).then((state) => {
        fontLoadStates.set(url, state);
        fontLoadRequests.delete(url);
        return state;
    });
    fontLoadRequests.set(url, request);
    return request;
}
/** Synchronous view of the font cache, for renderers that cannot await. */
function peekTextPanelFont(url) {
    return fontLoadStates.get(url);
}
class XriftTextPanelObject extends Group$4 {
    constructor() {
        super();
        this.plateGeometryKey = "";
        this.config = null;
        /** Guards against a slow font resolving after a later config replaced it. */
        this.fontGeneration = 0;
        this.onLayout = null;
        this.text = new Text();
        this.plate = new Mesh$6(new PlaneGeometry$2(1, 1), new MeshBasicMaterial$2());
        this.plate.visible = false;
        // Drawn before the glyphs so a translucent plate blends against the world
        // behind it rather than over the text it is meant to sit behind.
        this.plate.renderOrder = -1;
        this.add(this.plate);
        this.add(this.text);
    }
    /** Invoked after every sync, once the plate has been resized. */
    setLayoutListener(listener) {
        this.onLayout = listener;
    }
    update(config, backgroundTexture) {
        this.config = config;
        const text = this.text;
        text.text = config.text;
        text.color = config.color;
        text.fontSize = config.fontSize;
        text.maxWidth = config.maxWidth ?? Infinity;
        text.anchorX = config.anchorX;
        text.anchorY = config.anchorY;
        text.outlineWidth = config.outlineWidth;
        text.outlineColor = config.outlineColor;
        text.textAlign = config.textAlign ?? "center";
        text.lineHeight = config.lineHeight ?? "normal";
        text.letterSpacing = config.letterSpacing ?? 0;
        text.fontWeight = config.fontWeight ?? 400;
        text.lang = TEXT_PANEL_LANG;
        const background = config.background ?? DEFAULT_TEXT_BACKGROUND;
        const hasPlate = background.mode !== "none";
        // Only nudged when a plate exists: an offset applied to free-standing text
        // would bias its depth against unrelated geometry for no reason.
        text.depthOffset = hasPlate ? -1 : 0;
        this.applyPlateMaterial(background, backgroundTexture);
        // The plate is placed from whatever bounds are already known so a fixed
        // panel appears at once and an edited caption keeps its plate instead of
        // blinking out until the new typesetting lands.
        this.layoutPlate();
        this.applyFont(config);
    }
    dispose() {
        this.text.dispose();
        this.plate.geometry.dispose();
        this.plate.material.dispose();
        // three r186 gave Object3D its own dispose() and asks subclasses to call
        // it. A host on an older three has none, so it runs only where it exists.
        Group$4.prototype.dispose?.call(this);
    }
    /**
     * Decides the font before the Text is ever rendered, then typesets once.
     *
     * troika typesets from `onBeforeRender`, so the first drawn frame starts a
     * sync with whatever font is set at that moment, and a sync that never
     * completes silently swallows every sync queued behind it. Two consequences
     * shape this:
     *
     * - Assigning a URL that turns out to be unreachable is unrecoverable, which
     *   is why the file is fetched first and a failure falls back to troika's own
     *   face instead.
     * - Letting the first frame sync on troika's face while the bundled font
     *   downloads sends every glyph to its per-script fallback CDN, and if that
     *   CDN is blocked the Text is stuck there even after its own font arrives.
     *   Hiding the Text keeps `onBeforeRender` from firing until the decision is
     *   made; the background plate is already in place, so a panel is not blank
     *   while it waits.
     */
    applyFont(config) {
        const url = config.fontUrl ??
            resolveTextFontUrl(config.fontId, config.fontWeight, config.fontDirectoryUrl);
        const generation = ++this.fontGeneration;
        const known = peekTextPanelFont(url);
        if (known) {
            this.setFont(known === "loaded" ? url : null);
            return;
        }
        this.text.visible = false;
        void loadTextPanelFont(url).then((state) => {
            if (generation !== this.fontGeneration)
                return;
            this.setFont(state === "loaded" ? url : null);
            this.onLayout?.();
        });
    }
    setFont(url) {
        this.text.font = url;
        this.text.visible = true;
        this.text.sync(() => this.layoutPlate());
    }
    applyPlateMaterial(background, backgroundTexture) {
        const material = this.plate.material;
        if (background.mode === "none") {
            this.plate.visible = false;
            material.map = null;
            return;
        }
        const opacity = clampUnit$1(background.opacity);
        material.color.set(background.color);
        material.map = background.mode === "texture" ? backgroundTexture : null;
        material.opacity = opacity;
        material.transparent = opacity < 1 || background.mode === "texture";
        // Cutout rather than sorted blending: a signage PNG keeps writing depth, so
        // it does not disappear behind or in front of nearby world geometry.
        material.alphaTest = background.mode === "texture" ? 0.01 : 0;
        material.depthWrite = true;
        material.side = background.doubleSided ? DoubleSide$4 : FrontSide$3;
        material.toneMapped = false;
        material.needsUpdate = true;
    }
    layoutPlate() {
        const config = this.config;
        if (!config)
            return;
        const background = config.background ?? DEFAULT_TEXT_BACKGROUND;
        const plate = resolveTextPanelPlate(background, this.text.textRenderInfo?.blockBounds ?? null, config.anchorX, config.anchorY);
        if (!plate) {
            this.plate.visible = false;
            this.onLayout?.();
            return;
        }
        this.plate.visible = true;
        const borderRadius = background.borderRadius ?? 0;
        const geometryKey = `${plate.width}:${plate.height}:${borderRadius}`;
        if (geometryKey !== this.plateGeometryKey) {
            const previous = this.plate.geometry;
            this.plate.geometry = createTextPanelPlateGeometry(plate.width, plate.height, borderRadius);
            previous.dispose();
            this.plateGeometryKey = geometryKey;
        }
        this.plate.scale.set(plate.width, plate.height, 1);
        this.plate.position.set(plate.centerX, plate.centerY, -Math.abs(background.offset));
        this.onLayout?.();
    }
}
/** Unit geometry; scaling by width/height retains the requested radius in metres. */
function createTextPanelPlateGeometry(width, height, requestedRadius) {
    const radius = Number.isFinite(requestedRadius) ? Math.min(Math.max(0, requestedRadius), width / 2, height / 2) : 0;
    if (radius === 0)
        return new PlaneGeometry$2(1, 1);
    const rx = radius / width, ry = radius / height;
    const shape = new Shape$1();
    shape.moveTo(-0.5 + rx, -0.5);
    shape.lineTo(0.5 - rx, -0.5);
    shape.absellipse(0.5 - rx, -0.5 + ry, rx, ry, -Math.PI / 2, 0, false, 0);
    shape.lineTo(0.5, 0.5 - ry);
    shape.absellipse(0.5 - rx, 0.5 - ry, rx, ry, 0, Math.PI / 2, false, 0);
    shape.lineTo(-0.5 + rx, 0.5);
    shape.absellipse(-0.5 + rx, 0.5 - ry, rx, ry, Math.PI / 2, Math.PI, false, 0);
    shape.lineTo(-0.5, -0.5 + ry);
    shape.absellipse(-0.5 + rx, -0.5 + ry, rx, ry, Math.PI, Math.PI * 1.5, false, 0);
    shape.closePath();
    const geometry = new ShapeGeometry(shape, 8);
    const position = geometry.getAttribute("position"), uv = geometry.getAttribute("uv");
    for (let index = 0; index < position.count; index++)
        uv.setXY(index, position.getX(index) + 0.5, position.getY(index) + 0.5);
    return geometry;
}
function clampUnit$1(value) {
    if (!Number.isFinite(value))
        return 1;
    return Math.min(1, Math.max(0, value));
}

/**
 * Image component configuration and quad geometry, with no Three.js import.
 *
 * The authoring layer (SceneDocument, Inspector, compiler) and the renderers
 * describe an Image with the same types, the way the Text panel does, so a
 * picture cannot be sized one way while it is edited and another way once the
 * world is published. Keeping this file free of `three` is what lets the
 * document layer share it.
 */
/**
 * Size and centre of the quad in the Image's local space.
 *
 * `imageAspect` is width divided by height of the decoded picture, or `null`
 * when there is no picture to measure. Without a fixed height and without a
 * picture the quad is square, which is the honest shape for「まだ画像を選んで
 * いない」rather than a guess at what will be chosen.
 */
function resolveImageQuadPlate(config, imageAspect) {
    const width = Math.max(0.001, config.width);
    const aspect = imageAspect !== null && Number.isFinite(imageAspect) && imageAspect > 0
        ? imageAspect
        : 1;
    const height = Math.max(0.001, config.height !== undefined && Number.isFinite(config.height) && config.height > 0
        ? config.height
        : width / aspect);
    return {
        width,
        height,
        centerX: config.anchorX === "left" ? width / 2 : config.anchorX === "right" ? -width / 2 : 0,
        centerY: config.anchorY === "top" ? -height / 2 : config.anchorY === "bottom" ? height / 2 : 0,
    };
}

/**
 * Shared implementation of the Image component's rendering.
 *
 * One Three.js object backs every surface that draws a Studio Image: the
 * editor viewport, Play, the published runtime and the generated Classic
 * source. Keeping the quad, its sizing and its material handling here is what
 * stops a gallery picture from being one size while editing and another once
 * the world is uploaded — the same reason the Text panel is shared.
 *
 * The object is a `Group` with one child, a plane sized from the config and
 * the decoded picture's own aspect ratio, so an author sets a width and the
 * photo keeps its proportions without anyone typing a height.
 */
const {DoubleSide: DoubleSide$3,FrontSide: FrontSide$2,Group: Group$3,Mesh: Mesh$5,MeshBasicMaterial: MeshBasicMaterial$1,MeshStandardMaterial: MeshStandardMaterial$1,PlaneGeometry: PlaneGeometry$1} = await importShared('three');
/**
 * Width divided by height of a decoded Texture, or null when it is not known.
 *
 * Both an ordinary image and a KTX2 `CompressedTexture` report their size on
 * `image`, so one read serves every format the runtime loads.
 */
function imageTextureAspect(texture) {
    const image = texture?.image;
    const width = typeof image?.width === "number" ? image.width : 0;
    const height = typeof image?.height === "number" ? image.height : 0;
    return width > 0 && height > 0 ? width / height : null;
}
class XriftImageQuadObject extends Group$3 {
    constructor() {
        super();
        this.plate = new Mesh$5(new PlaneGeometry$1(1, 1), new MeshBasicMaterial$1());
        this.plate.visible = false;
        this.add(this.plate);
    }
    /**
     * Applies a config and the decoded picture.
     *
     * `awaitingTexture` says a picture was chosen but has not arrived yet. The
     * quad is hidden until it does rather than shown at a guessed size, the way
     * a text-fitted plate waits for its typesetting — a photo that pops in as a
     * square and then snaps to its real shape reads as a glitch.
     */
    update(config, texture, awaitingTexture = false) {
        this.applyMaterial(config, texture);
        if (awaitingTexture && !texture) {
            this.plate.visible = false;
            return;
        }
        const plate = resolveImageQuadPlate(config, imageTextureAspect(texture));
        this.plate.visible = true;
        this.plate.scale.set(plate.width, plate.height, 1);
        this.plate.position.set(plate.centerX, plate.centerY, 0);
    }
    dispose() {
        this.plate.geometry.dispose();
        this.plate.material.dispose();
        // three r186 gave Object3D its own dispose() and asks subclasses to call
        // it. A host on an older three has none, so it runs only where it exists.
        Group$3.prototype.dispose?.call(this);
    }
    applyMaterial(config, texture) {
        const wantsLit = config.lit;
        const current = this.plate.material;
        const isLit = current instanceof MeshStandardMaterial$1;
        if (wantsLit !== isLit) {
            current.dispose();
            this.plate.material = wantsLit
                ? new MeshStandardMaterial$1({ roughness: 1, metalness: 0 })
                : new MeshBasicMaterial$1();
        }
        const material = this.plate.material;
        const opacity = clampUnit(config.opacity);
        material.color.set(config.color);
        material.map = texture;
        material.opacity = opacity;
        material.transparent = true;
        if (config.alphaMode === "blend") {
            // Sorted blending: a soft edge or a translucent overlay composes over
            // whatever is behind it, at the cost of not writing depth.
            material.alphaTest = 0;
            material.depthWrite = false;
        }
        else {
            // Cutout rather than sorted blending: a photo or a signage PNG keeps
            // writing depth, so it never vanishes behind or in front of nearby
            // geometry. The same choice the Text plate makes for its image.
            material.alphaTest = 0.01;
            material.depthWrite = true;
        }
        material.side = config.doubleSided ? DoubleSide$3 : FrontSide$2;
        // An unlit picture is shown exactly as authored, so it skips tone mapping
        // the way the Text plate does; a lit one is part of the scene's light.
        material.toneMapped = wantsLit;
        material.needsUpdate = true;
    }
}
function clampUnit(value) {
    if (!Number.isFinite(value))
        return 1;
    return Math.min(1, Math.max(0, value));
}

const {jsx:_jsx$1} = await importShared('react/jsx-runtime');

const {useItem} = await importShared('@xrift/world-components');
function usePlacedItemId() {
    // `useItem` throws outside an `ItemProvider` and the SDK exports no other way
    // to ask. The context is read before it throws, so the hooks this component
    // calls are the same on every render either way.
    try {
        return useItem().id ?? null;
    }
    catch {
        return null;
    }
}
/**
 * The root of what one placement of an Item renders.
 *
 * In a world, and in Studio's Play, nothing was placed: the id is `null` and
 * everything underneath behaves as it always has.
 */
function XriftPlacement({ children }) {
    return (_jsx$1(XriftPlacementProvider, { value: usePlacedItemId(), children: children }));
}

const MAX_EXTRUDE_PROFILE_POINTS = 128;
const MAX_EXTRUDE_LOCAL_COORDINATE = 1000;
const MIN_EXTRUDE_DEPTH = 0.0001;
const MAX_EXTRUDE_DEPTH = 1000;
const EPSILON$1 = 1e-9;
/** Returns an actionable error before triangulation allocates any geometry. */
function validateXriftExtrudeProfile(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return "Extrude must contain points and depth";
    }
    const profile = value;
    for (const key of Object.keys(profile)) {
        if (key !== "points" && key !== "depth" && !(key === "kind" && profile.kind === "extrude")) {
            return `Extrude option ${key} is unsupported; use only points and depth`;
        }
    }
    if (!Array.isArray(profile.points) || profile.points.length < 3 || profile.points.length > MAX_EXTRUDE_PROFILE_POINTS) {
        return `Extrude points must contain 3..${MAX_EXTRUDE_PROFILE_POINTS} vertices with implicit closure`;
    }
    if (typeof profile.depth !== "number" || !Number.isFinite(profile.depth) || profile.depth < MIN_EXTRUDE_DEPTH || profile.depth > MAX_EXTRUDE_DEPTH) {
        return `Extrude depth must be finite and within ${MIN_EXTRUDE_DEPTH}..${MAX_EXTRUDE_DEPTH} metres`;
    }
    for (const [index, point] of profile.points.entries()) {
        if (!Array.isArray(point) || point.length !== 2 || !point.every(entry => typeof entry === "number" && Number.isFinite(entry) && Math.abs(entry) <= MAX_EXTRUDE_LOCAL_COORDINATE)) {
            return `Extrude points[${index}] must be finite [x, y] within +/-${MAX_EXTRUDE_LOCAL_COORDINATE} metres`;
        }
    }
    const points = profile.points;
    let area = 0;
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        area += (a[0] - points[0][0]) * (b[1] - points[0][1]) - (b[0] - points[0][0]) * (a[1] - points[0][1]);
        for (let j = i + 1; j < points.length; j += 1) {
            const c = points[j];
            if (Math.abs(a[0] - c[0]) <= EPSILON$1 && Math.abs(a[1] - c[1]) <= EPSILON$1) {
                return `Extrude points[${i}] and points[${j}] repeat a vertex; closure is implicit`;
            }
            const d = points[(j + 1) % points.length];
            if ((i + 1) % points.length === j || (j + 1) % points.length === i)
                continue;
            if (segmentsMeet(a, b, c, d))
                return `Extrude edges ${i} and ${j} intersect or touch`;
        }
        // Adjacent collinear edges may continue straight, but cannot double back.
        const c = points[(i + 2) % points.length];
        if (Math.abs(cross(a, b, c)) <= EPSILON$1 && (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0) {
            return `Extrude edges at points[${(i + 1) % points.length}] overlap`;
        }
    }
    return Math.abs(area) <= EPSILON$1 ? "Extrude profile must enclose a nonzero area" : null;
}
function isXriftExtrudeProfile(value) {
    return validateXriftExtrudeProfile(value) === null;
}
function cross(a, b, c) {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}
function onSegment(a, b, p) {
    return Math.abs(cross(a, b, p)) <= EPSILON$1 && p[0] >= Math.min(a[0], b[0]) - EPSILON$1 && p[0] <= Math.max(a[0], b[0]) + EPSILON$1 && p[1] >= Math.min(a[1], b[1]) - EPSILON$1 && p[1] <= Math.max(a[1], b[1]) + EPSILON$1;
}
function segmentsMeet(a, b, c, d) {
    const ac = cross(a, b, c), ad = cross(a, b, d), ca = cross(c, d, a), cb = cross(c, d, b);
    return (((ac > EPSILON$1 && ad < -EPSILON$1) || (ac < -EPSILON$1 && ad > EPSILON$1)) && ((ca > EPSILON$1 && cb < -EPSILON$1) || (ca < -EPSILON$1 && cb > EPSILON$1))) || onSegment(a, b, c) || onSegment(a, b, d) || onSegment(c, d, a) || onSegment(c, d, b);
}

const {ExtrudeGeometry,Shape,Vector2: Vector2$2} = await importShared('three');
/** One geometry factory for Edit, Play, JSX publication and the Three runtime. */
function createXriftExtrudeGeometry(profile) {
    const error = validateXriftExtrudeProfile(profile);
    if (error)
        throw new Error(error);
    const shape = new Shape(profile.points.map(([x, y]) => new Vector2$2(x, y)));
    return new ExtrudeGeometry(shape, { depth: profile.depth, steps: 1, bevelEnabled: false, curveSegments: 1 });
}

const XRIFT_CYLINDER_RADIUS_MIN = 0;
const XRIFT_CYLINDER_RADIUS_MAX = 1000;
const XRIFT_CYLINDER_HEIGHT_MIN = 0.001;
const XRIFT_CYLINDER_HEIGHT_MAX = 1000;
const XRIFT_CYLINDER_RADIAL_SEGMENTS_MIN = 3;
const XRIFT_CYLINDER_RADIAL_SEGMENTS_MAX = 256;
const XRIFT_CYLINDER_HEIGHT_SEGMENTS_MIN = 1;
const XRIFT_CYLINDER_HEIGHT_SEGMENTS_MAX = 128;
const XRIFT_CYLINDER_THETA_LENGTH_MIN = 1e-3;
const XRIFT_CYLINDER_THETA_LENGTH_MAX = Math.PI * 2;
const DEFAULT_XRIFT_CYLINDER_GEOMETRY = {
    radiusTop: 0.5,
    radiusBottom: 0.5,
    height: 1,
    radialSegments: 32,
    heightSegments: 1,
    openEnded: false,
    thetaStart: 0,
    thetaLength: Math.PI * 2,
};
const EPSILON = 1e-6;
function validateXriftCylinderGeometryOptions(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return "Cylinderの形状設定はオブジェクトで指定してください";
    }
    const candidate = value;
    const radiusTop = candidate.radiusTop === undefined
        ? DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusTop
        : candidate.radiusTop;
    const radiusBottom = candidate.radiusBottom === undefined
        ? DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusBottom
        : candidate.radiusBottom;
    if (typeof radiusTop !== "number" ||
        !Number.isFinite(radiusTop) ||
        radiusTop < XRIFT_CYLINDER_RADIUS_MIN ||
        radiusTop > XRIFT_CYLINDER_RADIUS_MAX) {
        return `radiusTopは${XRIFT_CYLINDER_RADIUS_MIN}以上${XRIFT_CYLINDER_RADIUS_MAX}以下の数値で指定してください`;
    }
    if (typeof radiusBottom !== "number" ||
        !Number.isFinite(radiusBottom) ||
        radiusBottom < XRIFT_CYLINDER_RADIUS_MIN ||
        radiusBottom > XRIFT_CYLINDER_RADIUS_MAX) {
        return `radiusBottomは${XRIFT_CYLINDER_RADIUS_MIN}以上${XRIFT_CYLINDER_RADIUS_MAX}以下の数値で指定してください`;
    }
    if (radiusTop <= 0 && radiusBottom <= 0) {
        return "radiusTopとradiusBottomのどちらかは0より大きい値にしてください";
    }
    if (candidate.height !== undefined) {
        if (typeof candidate.height !== "number" ||
            !Number.isFinite(candidate.height) ||
            candidate.height < XRIFT_CYLINDER_HEIGHT_MIN ||
            candidate.height > XRIFT_CYLINDER_HEIGHT_MAX) {
            return `heightは${XRIFT_CYLINDER_HEIGHT_MIN}以上${XRIFT_CYLINDER_HEIGHT_MAX}以下の数値で指定してください`;
        }
    }
    if (candidate.radialSegments !== undefined) {
        if (typeof candidate.radialSegments !== "number" ||
            !Number.isInteger(candidate.radialSegments) ||
            candidate.radialSegments < XRIFT_CYLINDER_RADIAL_SEGMENTS_MIN ||
            candidate.radialSegments > XRIFT_CYLINDER_RADIAL_SEGMENTS_MAX) {
            return `radialSegmentsは${XRIFT_CYLINDER_RADIAL_SEGMENTS_MIN}以上${XRIFT_CYLINDER_RADIAL_SEGMENTS_MAX}以下の整数で指定してください`;
        }
    }
    if (candidate.heightSegments !== undefined) {
        if (typeof candidate.heightSegments !== "number" ||
            !Number.isInteger(candidate.heightSegments) ||
            candidate.heightSegments < XRIFT_CYLINDER_HEIGHT_SEGMENTS_MIN ||
            candidate.heightSegments > XRIFT_CYLINDER_HEIGHT_SEGMENTS_MAX) {
            return `heightSegmentsは${XRIFT_CYLINDER_HEIGHT_SEGMENTS_MIN}以上${XRIFT_CYLINDER_HEIGHT_SEGMENTS_MAX}以下の整数で指定してください`;
        }
    }
    if (candidate.openEnded !== undefined && typeof candidate.openEnded !== "boolean") {
        return "openEndedは真偽値で指定してください";
    }
    if (candidate.thetaStart !== undefined) {
        if (typeof candidate.thetaStart !== "number" || !Number.isFinite(candidate.thetaStart)) {
            return "thetaStartは有限な数値で指定してください";
        }
    }
    if (candidate.thetaLength !== undefined) {
        if (typeof candidate.thetaLength !== "number" ||
            !Number.isFinite(candidate.thetaLength) ||
            candidate.thetaLength < XRIFT_CYLINDER_THETA_LENGTH_MIN ||
            candidate.thetaLength > XRIFT_CYLINDER_THETA_LENGTH_MAX + EPSILON) {
            return "thetaLengthは0より大きく2π以下の数値で指定してください";
        }
    }
    return null;
}
function isXriftCylinderGeometryOptions(value) {
    return validateXriftCylinderGeometryOptions(value) === null;
}
function resolveXriftCylinderGeometryOptions(options) {
    if (!options)
        return { ...DEFAULT_XRIFT_CYLINDER_GEOMETRY };
    const radiusTop = typeof options.radiusTop === "number" && Number.isFinite(options.radiusTop)
        ? Math.min(Math.max(options.radiusTop, XRIFT_CYLINDER_RADIUS_MIN), XRIFT_CYLINDER_RADIUS_MAX)
        : DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusTop;
    const radiusBottom = typeof options.radiusBottom === "number" && Number.isFinite(options.radiusBottom)
        ? Math.min(Math.max(options.radiusBottom, XRIFT_CYLINDER_RADIUS_MIN), XRIFT_CYLINDER_RADIUS_MAX)
        : DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusBottom;
    const safeRadiusTop = radiusTop <= 0 && radiusBottom <= 0
        ? DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusTop
        : radiusTop;
    const safeRadiusBottom = radiusTop <= 0 && radiusBottom <= 0
        ? DEFAULT_XRIFT_CYLINDER_GEOMETRY.radiusBottom
        : radiusBottom;
    const height = typeof options.height === "number" && Number.isFinite(options.height)
        ? Math.min(Math.max(options.height, XRIFT_CYLINDER_HEIGHT_MIN), XRIFT_CYLINDER_HEIGHT_MAX)
        : DEFAULT_XRIFT_CYLINDER_GEOMETRY.height;
    const radialSegments = typeof options.radialSegments === "number" && Number.isFinite(options.radialSegments)
        ? Math.min(Math.max(Math.round(options.radialSegments), XRIFT_CYLINDER_RADIAL_SEGMENTS_MIN), XRIFT_CYLINDER_RADIAL_SEGMENTS_MAX)
        : DEFAULT_XRIFT_CYLINDER_GEOMETRY.radialSegments;
    const heightSegments = typeof options.heightSegments === "number" && Number.isFinite(options.heightSegments)
        ? Math.min(Math.max(Math.round(options.heightSegments), XRIFT_CYLINDER_HEIGHT_SEGMENTS_MIN), XRIFT_CYLINDER_HEIGHT_SEGMENTS_MAX)
        : DEFAULT_XRIFT_CYLINDER_GEOMETRY.heightSegments;
    const openEnded = typeof options.openEnded === "boolean"
        ? options.openEnded
        : DEFAULT_XRIFT_CYLINDER_GEOMETRY.openEnded;
    const thetaStart = typeof options.thetaStart === "number" && Number.isFinite(options.thetaStart)
        ? options.thetaStart
        : DEFAULT_XRIFT_CYLINDER_GEOMETRY.thetaStart;
    const thetaLength = typeof options.thetaLength === "number" && Number.isFinite(options.thetaLength)
        ? Math.min(Math.max(options.thetaLength, XRIFT_CYLINDER_THETA_LENGTH_MIN), XRIFT_CYLINDER_THETA_LENGTH_MAX)
        : DEFAULT_XRIFT_CYLINDER_GEOMETRY.thetaLength;
    return {
        radiusTop: safeRadiusTop,
        radiusBottom: safeRadiusBottom,
        height,
        radialSegments,
        heightSegments,
        openEnded,
        thetaStart,
        thetaLength,
    };
}
function resolveXriftCylinderGeometryArgs(options) {
    const resolved = resolveXriftCylinderGeometryOptions(options);
    return [
        resolved.radiusTop,
        resolved.radiusBottom,
        resolved.height,
        resolved.radialSegments,
        resolved.heightSegments,
        resolved.openEnded,
        resolved.thetaStart,
        resolved.thetaLength,
    ];
}

const {BufferGeometry: BufferGeometry$3,FileLoader: FileLoader$1,Float32BufferAttribute: Float32BufferAttribute$1,Group: Group$2,LineBasicMaterial,LineSegments,Loader: Loader$1,Material: Material$1,Mesh: Mesh$4,MeshPhongMaterial,Points,PointsMaterial,Vector3: Vector3$4,Color: Color$5,SRGBColorSpace: SRGBColorSpace$3} = await importShared('three');


// o object_name | g group_name
const _object_pattern = /^[og]\s*(.+)?/;
// mtllib file_reference
const _material_library_pattern = /^mtllib /;
// usemtl material_name
const _material_use_pattern = /^usemtl /;
// usemap map_name
const _map_use_pattern = /^usemap /;
const _face_vertex_data_separator_pattern = /\s+/;

const _vA = new Vector3$4();
const _vB = new Vector3$4();
const _vC = new Vector3$4();

const _ab = new Vector3$4();
const _cb = new Vector3$4();

const _color$1 = new Color$5();

function ParserState() {

	const state = {
		objects: [],
		object: {},

		vertices: [],
		normals: [],
		colors: [],
		uvs: [],

		materials: {},
		materialLibraries: [],

		startObject: function ( name, fromDeclaration ) {

			// If the current object (initial from reset) is not from a g/o declaration in the parsed
			// file. We need to use it for the first parsed g/o to keep things in sync.
			if ( this.object && this.object.fromDeclaration === false ) {

				this.object.name = name;
				this.object.fromDeclaration = ( fromDeclaration !== false );
				return;

			}

			const previousMaterial = ( this.object && typeof this.object.currentMaterial === 'function' ? this.object.currentMaterial() : undefined );

			if ( this.object && typeof this.object._finalize === 'function' ) {

				this.object._finalize( true );

			}

			this.object = {
				name: name || '',
				fromDeclaration: ( fromDeclaration !== false ),

				geometry: {
					vertices: [],
					normals: [],
					colors: [],
					uvs: [],
					hasUVIndices: false
				},
				materials: [],
				smooth: true,

				startMaterial: function ( name, libraries ) {

					const previous = this._finalize( false );

					// New usemtl declaration overwrites an inherited material, except if faces were declared
					// after the material, then it must be preserved for proper MultiMaterial continuation.
					if ( previous && ( previous.inherited || previous.groupCount <= 0 ) ) {

						this.materials.splice( previous.index, 1 );

					}

					const material = {
						index: this.materials.length,
						name: name || '',
						mtllib: ( Array.isArray( libraries ) && libraries.length > 0 ? libraries[ libraries.length - 1 ] : '' ),
						smooth: ( previous !== undefined ? previous.smooth : this.smooth ),
						groupStart: ( previous !== undefined ? previous.groupEnd : 0 ),
						groupEnd: -1,
						groupCount: -1,
						inherited: false,

						clone: function ( index ) {

							const cloned = {
								index: ( typeof index === 'number' ? index : this.index ),
								name: this.name,
								mtllib: this.mtllib,
								smooth: this.smooth,
								groupStart: 0,
								groupEnd: -1,
								groupCount: -1,
								inherited: false
							};
							cloned.clone = this.clone.bind( cloned );
							return cloned;

						}
					};

					this.materials.push( material );

					return material;

				},

				currentMaterial: function () {

					if ( this.materials.length > 0 ) {

						return this.materials[ this.materials.length - 1 ];

					}

					return undefined;

				},

				_finalize: function ( end ) {

					const lastMultiMaterial = this.currentMaterial();
					if ( lastMultiMaterial && lastMultiMaterial.groupEnd === -1 ) {

						lastMultiMaterial.groupEnd = this.geometry.vertices.length / 3;
						lastMultiMaterial.groupCount = lastMultiMaterial.groupEnd - lastMultiMaterial.groupStart;
						lastMultiMaterial.inherited = false;

					}

					// Ignore objects tail materials if no face declarations followed them before a new o/g started.
					if ( end && this.materials.length > 1 ) {

						for ( let mi = this.materials.length - 1; mi >= 0; mi -- ) {

							if ( this.materials[ mi ].groupCount <= 0 ) {

								this.materials.splice( mi, 1 );

							}

						}

					}

					// Guarantee at least one empty material, this makes the creation later more straight forward.
					if ( end && this.materials.length === 0 ) {

						this.materials.push( {
							name: '',
							smooth: this.smooth
						} );

					}

					return lastMultiMaterial;

				}
			};

			// Inherit previous objects material.
			// Spec tells us that a declared material must be set to all objects until a new material is declared.
			// If a usemtl declaration is encountered while this new object is being parsed, it will
			// overwrite the inherited material. Exception being that there was already face declarations
			// to the inherited material, then it will be preserved for proper MultiMaterial continuation.

			if ( previousMaterial && previousMaterial.name && typeof previousMaterial.clone === 'function' ) {

				const declared = previousMaterial.clone( 0 );
				declared.inherited = true;
				this.object.materials.push( declared );

			}

			this.objects.push( this.object );

		},

		finalize: function () {

			if ( this.object && typeof this.object._finalize === 'function' ) {

				this.object._finalize( true );

			}

		},

		parseVertexIndex: function ( value, len ) {

			const index = parseInt( value, 10 );
			return ( index >= 0 ? index - 1 : index + len / 3 ) * 3;

		},

		parseNormalIndex: function ( value, len ) {

			const index = parseInt( value, 10 );
			return ( index >= 0 ? index - 1 : index + len / 3 ) * 3;

		},

		parseUVIndex: function ( value, len ) {

			const index = parseInt( value, 10 );
			return ( index >= 0 ? index - 1 : index + len / 2 ) * 2;

		},

		addVertex: function ( a, b, c ) {

			const src = this.vertices;
			const dst = this.object.geometry.vertices;

			dst.push( src[ a + 0 ], src[ a + 1 ], src[ a + 2 ] );
			dst.push( src[ b + 0 ], src[ b + 1 ], src[ b + 2 ] );
			dst.push( src[ c + 0 ], src[ c + 1 ], src[ c + 2 ] );

		},

		addVertexPoint: function ( a ) {

			const src = this.vertices;
			const dst = this.object.geometry.vertices;

			dst.push( src[ a + 0 ], src[ a + 1 ], src[ a + 2 ] );

		},

		addVertexLine: function ( a ) {

			const src = this.vertices;
			const dst = this.object.geometry.vertices;

			dst.push( src[ a + 0 ], src[ a + 1 ], src[ a + 2 ] );

		},

		addNormal: function ( a, b, c ) {

			const src = this.normals;
			const dst = this.object.geometry.normals;

			dst.push( src[ a + 0 ], src[ a + 1 ], src[ a + 2 ] );
			dst.push( src[ b + 0 ], src[ b + 1 ], src[ b + 2 ] );
			dst.push( src[ c + 0 ], src[ c + 1 ], src[ c + 2 ] );

		},

		addFaceNormal: function ( a, b, c ) {

			const src = this.vertices;
			const dst = this.object.geometry.normals;

			_vA.fromArray( src, a );
			_vB.fromArray( src, b );
			_vC.fromArray( src, c );

			_cb.subVectors( _vC, _vB );
			_ab.subVectors( _vA, _vB );
			_cb.cross( _ab );

			_cb.normalize();

			dst.push( _cb.x, _cb.y, _cb.z );
			dst.push( _cb.x, _cb.y, _cb.z );
			dst.push( _cb.x, _cb.y, _cb.z );

		},

		addColor: function ( a, b, c ) {

			const src = this.colors;
			const dst = this.object.geometry.colors;

			if ( src[ a ] !== undefined ) dst.push( src[ a + 0 ], src[ a + 1 ], src[ a + 2 ] );
			if ( src[ b ] !== undefined ) dst.push( src[ b + 0 ], src[ b + 1 ], src[ b + 2 ] );
			if ( src[ c ] !== undefined ) dst.push( src[ c + 0 ], src[ c + 1 ], src[ c + 2 ] );

		},

		addUV: function ( a, b, c ) {

			const src = this.uvs;
			const dst = this.object.geometry.uvs;

			dst.push( src[ a + 0 ], src[ a + 1 ] );
			dst.push( src[ b + 0 ], src[ b + 1 ] );
			dst.push( src[ c + 0 ], src[ c + 1 ] );

		},

		addDefaultUV: function () {

			const dst = this.object.geometry.uvs;

			dst.push( 0, 0 );
			dst.push( 0, 0 );
			dst.push( 0, 0 );

		},

		addUVLine: function ( a ) {

			const src = this.uvs;
			const dst = this.object.geometry.uvs;

			dst.push( src[ a + 0 ], src[ a + 1 ] );

		},

		addFace: function ( a, b, c, ua, ub, uc, na, nb, nc ) {

			const vLen = this.vertices.length;

			let ia = this.parseVertexIndex( a, vLen );
			let ib = this.parseVertexIndex( b, vLen );
			let ic = this.parseVertexIndex( c, vLen );

			this.addVertex( ia, ib, ic );
			this.addColor( ia, ib, ic );

			// normals

			if ( na !== undefined && na !== '' ) {

				const nLen = this.normals.length;

				ia = this.parseNormalIndex( na, nLen );
				ib = this.parseNormalIndex( nb, nLen );
				ic = this.parseNormalIndex( nc, nLen );

				this.addNormal( ia, ib, ic );

			} else {

				this.addFaceNormal( ia, ib, ic );

			}

			// uvs

			if ( ua !== undefined && ua !== '' ) {

				const uvLen = this.uvs.length;

				ia = this.parseUVIndex( ua, uvLen );
				ib = this.parseUVIndex( ub, uvLen );
				ic = this.parseUVIndex( uc, uvLen );

				this.addUV( ia, ib, ic );

				this.object.geometry.hasUVIndices = true;

			} else {

				// add placeholder values (for inconsistent face definitions)

				this.addDefaultUV();

			}

		},

		addPointGeometry: function ( vertices ) {

			this.object.geometry.type = 'Points';

			const vLen = this.vertices.length;

			for ( let vi = 0, l = vertices.length; vi < l; vi ++ ) {

				const index = this.parseVertexIndex( vertices[ vi ], vLen );

				this.addVertexPoint( index );
				this.addColor( index );

			}

		},

		addLineGeometry: function ( vertices, uvs ) {

			this.object.geometry.type = 'Line';

			const vLen = this.vertices.length;
			const uvLen = this.uvs.length;

			// a line statement defines a polyline, so convert it to pairs of vertices for line segments

			for ( let vi = 0, l = vertices.length - 1; vi < l; vi ++ ) {

				this.addVertexLine( this.parseVertexIndex( vertices[ vi ], vLen ) );
				this.addVertexLine( this.parseVertexIndex( vertices[ vi + 1 ], vLen ) );

			}

			for ( let uvi = 0, l = uvs.length - 1; uvi < l; uvi ++ ) {

				this.addUVLine( this.parseUVIndex( uvs[ uvi ], uvLen ) );
				this.addUVLine( this.parseUVIndex( uvs[ uvi + 1 ], uvLen ) );

			}

		}

	};

	state.startObject( '', false );

	return state;

}


/**
 * A loader for the OBJ format.
 *
 * The [OBJ format](https://en.wikipedia.org/wiki/Wavefront_.obj_file) is a simple data-format that
 * represents 3D geometry in a human readable format as the position of each vertex, the UV position of
 * each texture coordinate vertex, vertex normals, and the faces that make each polygon defined as a list
 * of vertices, and texture vertices.
 *
 * ```js
 * const loader = new OBJLoader();
 * const object = await loader.loadAsync( 'models/monster.obj' );
 * scene.add( object );
 * ```
 *
 * @augments Loader
 * @three_import import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
 */
class OBJLoader extends Loader$1 {

	/**
	 * Constructs a new OBJ loader.
	 *
	 * @param {LoadingManager} [manager] - The loading manager.
	 */
	constructor( manager ) {

		super( manager );

		/**
		 * A reference to a material creator.
		 *
		 * @type {?MaterialCreator}
		 * @default null
		 */
		this.materials = null;

	}

	/**
	 * Starts loading from the given URL and passes the loaded OBJ asset
	 * to the `onLoad()` callback.
	 *
	 * @param {string} url - The path/URL of the file to be loaded. This can also be a data URI.
	 * @param {function(Group)} onLoad - Executed when the loading process has been finished.
	 * @param {onProgressCallback} onProgress - Executed while the loading is in progress.
	 * @param {onErrorCallback} onError - Executed when errors occur.
	 */
	load( url, onLoad, onProgress, onError ) {

		const scope = this;

		const loader = new FileLoader$1( this.manager );
		loader.setPriority( this.priority );
		loader.setCache( this.cache );
		loader.setPath( this.path );
		loader.setRequestHeader( this.requestHeader );
		loader.setWithCredentials( this.withCredentials );
		loader.load( url, function ( text ) {

			try {

				onLoad( scope.parse( text ) );

			} catch ( e ) {

				if ( onError ) {

					onError( e );

				} else {

					console.error( e );

				}

				scope.manager.itemError( url );

			}

		}, onProgress, onError );

	}

	/**
	 * Sets the material creator for this OBJ. This object is loaded via {@link MTLLoader}.
	 *
	 * @param {MaterialCreator} materials - An object that creates the materials for this OBJ.
	 * @return {OBJLoader} A reference to this loader.
	 */
	setMaterials( materials ) {

		this.materials = materials;

		return this;

	}

	/**
	 * Parses the given OBJ data and returns the resulting group.
	 *
	 * @param {string} text - The raw OBJ data as a string.
	 * @return {Group} The parsed OBJ.
	 */
	parse( text ) {

		const state = new ParserState();

		if ( text.indexOf( '\r\n' ) !== -1 ) {

			// This is faster than String.split with regex that splits on both
			text = text.replace( /\r\n/g, '\n' );

		}

		if ( text.indexOf( '\\\n' ) !== -1 ) {

			// join lines separated by a line continuation character (\)
			text = text.replace( /\\\n/g, '' );

		}

		const lines = text.split( '\n' );
		let result = [];

		for ( let i = 0, l = lines.length; i < l; i ++ ) {

			const line = lines[ i ].trimStart();

			if ( line.length === 0 ) continue;

			const lineFirstChar = line.charAt( 0 );

			// @todo invoke passed in handler if any
			if ( lineFirstChar === '#' ) continue; // skip comments

			if ( lineFirstChar === 'v' ) {

				const data = line.split( _face_vertex_data_separator_pattern );

				switch ( data[ 0 ] ) {

					case 'v':
						state.vertices.push(
							parseFloat( data[ 1 ] ),
							parseFloat( data[ 2 ] ),
							parseFloat( data[ 3 ] )
						);
						if ( data.length >= 7 ) {

							_color$1.setRGB(
								parseFloat( data[ 4 ] ),
								parseFloat( data[ 5 ] ),
								parseFloat( data[ 6 ] ),
								SRGBColorSpace$3
							);

							state.colors.push( _color$1.r, _color$1.g, _color$1.b );

						} else {

							// if no colors are defined, add placeholders so color and vertex indices match

							state.colors.push( undefined, undefined, undefined );

						}

						break;
					case 'vn':
						state.normals.push(
							parseFloat( data[ 1 ] ),
							parseFloat( data[ 2 ] ),
							parseFloat( data[ 3 ] )
						);
						break;
					case 'vt':
						state.uvs.push(
							parseFloat( data[ 1 ] ),
							parseFloat( data[ 2 ] )
						);
						break;

				}

			} else if ( lineFirstChar === 'f' ) {

				const lineData = line.slice( 1 ).trim();
				const vertexData = lineData.split( _face_vertex_data_separator_pattern );
				const faceVertices = [];

				// Parse the face vertex data into an easy to work with format

				for ( let j = 0, jl = vertexData.length; j < jl; j ++ ) {

					const vertex = vertexData[ j ];

					if ( vertex.length > 0 ) {

						const vertexParts = vertex.split( '/' );
						faceVertices.push( vertexParts );

					}

				}

				// Draw an edge between the first vertex and all subsequent vertices to form an n-gon

				const v1 = faceVertices[ 0 ];

				for ( let j = 1, jl = faceVertices.length - 1; j < jl; j ++ ) {

					const v2 = faceVertices[ j ];
					const v3 = faceVertices[ j + 1 ];

					state.addFace(
						v1[ 0 ], v2[ 0 ], v3[ 0 ],
						v1[ 1 ], v2[ 1 ], v3[ 1 ],
						v1[ 2 ], v2[ 2 ], v3[ 2 ]
					);

				}

			} else if ( lineFirstChar === 'l' ) {

				const lineParts = line.substring( 1 ).trim().split( _face_vertex_data_separator_pattern );
				let lineVertices = [];
				const lineUVs = [];

				if ( line.indexOf( '/' ) === -1 ) {

					lineVertices = lineParts;

				} else {

					for ( let li = 0, llen = lineParts.length; li < llen; li ++ ) {

						const parts = lineParts[ li ].split( '/' );

						if ( parts[ 0 ] !== '' ) lineVertices.push( parts[ 0 ] );
						if ( parts[ 1 ] !== '' ) lineUVs.push( parts[ 1 ] );

					}

				}

				state.addLineGeometry( lineVertices, lineUVs );

			} else if ( lineFirstChar === 'p' ) {

				const lineData = line.slice( 1 ).trim();
				const pointData = lineData.split( _face_vertex_data_separator_pattern );

				state.addPointGeometry( pointData );

			} else if ( ( result = _object_pattern.exec( line ) ) !== null ) {

				// o object_name
				// or
				// g group_name

				// WORKAROUND: https://bugs.chromium.org/p/v8/issues/detail?id=2869
				// let name = result[ 0 ].slice( 1 ).trim();
				const name = ( ' ' + result[ 0 ].slice( 1 ).trim() ).slice( 1 );

				state.startObject( name );

			} else if ( _material_use_pattern.test( line ) ) {

				// material

				state.object.startMaterial( line.substring( 7 ).trim(), state.materialLibraries );

			} else if ( _material_library_pattern.test( line ) ) {

				// mtl file

				state.materialLibraries.push( line.substring( 7 ).trim() );

			} else if ( _map_use_pattern.test( line ) ) {

				// the line is parsed but ignored since the loader assumes textures are defined MTL files
				// (according to https://www.okino.com/conv/imp_wave.htm, 'usemap' is the old-style Wavefront texture reference method)

				console.warn( 'THREE.OBJLoader: Rendering identifier "usemap" not supported. Textures must be defined in MTL files.' );

			} else if ( lineFirstChar === 's' ) {

				result = line.split( ' ' );

				// smooth shading

				// @todo Handle files that have varying smooth values for a set of faces inside one geometry,
				// but does not define a usemtl for each face set.
				// This should be detected and a dummy material created (later MultiMaterial and geometry groups).
				// This requires some care to not create extra material on each smooth value for "normal" obj files.
				// where explicit usemtl defines geometry groups.
				// Example asset: examples/models/obj/cerberus/Cerberus.obj

				/*
					 * http://paulbourke.net/dataformats/obj/
					 *
					 * From chapter "Grouping" Syntax explanation "s group_number":
					 * "group_number is the smoothing group number. To turn off smoothing groups, use a value of 0 or off.
					 * Polygonal elements use group numbers to put elements in different smoothing groups. For free-form
					 * surfaces, smoothing groups are either turned on or off; there is no difference between values greater
					 * than 0."
					 */
				if ( result.length > 1 ) {

					const value = result[ 1 ].trim().toLowerCase();
					state.object.smooth = ( value !== '0' && value !== 'off' );

				} else {

					// ZBrush can produce "s" lines #11707
					state.object.smooth = true;

				}

				const material = state.object.currentMaterial();
				if ( material ) material.smooth = state.object.smooth;

			} else {

				// Handle null terminated files without exception
				if ( line === '\0' ) continue;

				console.warn( 'THREE.OBJLoader: Unexpected line: "' + line + '"' );

			}

		}

		state.finalize();

		const container = new Group$2();
		container.materialLibraries = [].concat( state.materialLibraries );

		const hasPrimitives = ! ( state.objects.length === 1 && state.objects[ 0 ].geometry.vertices.length === 0 );

		if ( hasPrimitives === true ) {

			for ( let i = 0, l = state.objects.length; i < l; i ++ ) {

				const object = state.objects[ i ];
				const geometry = object.geometry;
				const materials = object.materials;
				const isLine = ( geometry.type === 'Line' );
				const isPoints = ( geometry.type === 'Points' );
				let hasVertexColors = false;

				// Skip o/g line declarations that did not follow with any faces
				if ( geometry.vertices.length === 0 ) continue;

				const buffergeometry = new BufferGeometry$3();

				buffergeometry.setAttribute( 'position', new Float32BufferAttribute$1( geometry.vertices, 3 ) );

				if ( geometry.normals.length > 0 ) {

					buffergeometry.setAttribute( 'normal', new Float32BufferAttribute$1( geometry.normals, 3 ) );

				}

				if ( geometry.colors.length > 0 ) {

					hasVertexColors = true;
					buffergeometry.setAttribute( 'color', new Float32BufferAttribute$1( geometry.colors, 3 ) );

				}

				if ( geometry.hasUVIndices === true ) {

					buffergeometry.setAttribute( 'uv', new Float32BufferAttribute$1( geometry.uvs, 2 ) );

				}

				// Create materials

				const createdMaterials = [];

				for ( let mi = 0, miLen = materials.length; mi < miLen; mi ++ ) {

					const sourceMaterial = materials[ mi ];
					const materialHash = sourceMaterial.name + '_' + sourceMaterial.smooth + '_' + hasVertexColors;
					let material = state.materials[ materialHash ];

					if ( this.materials !== null ) {

						material = this.materials.create( sourceMaterial.name );

						// mtl etc. loaders probably can't create line materials correctly, copy properties to a line material.
						if ( isLine && material && ! ( material instanceof LineBasicMaterial ) ) {

							const materialLine = new LineBasicMaterial();
							Material$1.prototype.copy.call( materialLine, material );
							materialLine.color.copy( material.color );
							material = materialLine;

						} else if ( isPoints && material && ! ( material instanceof PointsMaterial ) ) {

							const materialPoints = new PointsMaterial( { size: 10, sizeAttenuation: false } );
							Material$1.prototype.copy.call( materialPoints, material );
							materialPoints.color.copy( material.color );
							materialPoints.map = material.map;
							material = materialPoints;

						}

					}

					if ( material === undefined ) {

						if ( isLine ) {

							material = new LineBasicMaterial();

						} else if ( isPoints ) {

							material = new PointsMaterial( { size: 1, sizeAttenuation: false } );

						} else {

							material = new MeshPhongMaterial();

						}

						material.name = sourceMaterial.name;
						material.flatShading = sourceMaterial.smooth ? false : true;
						material.vertexColors = hasVertexColors;

						state.materials[ materialHash ] = material;

					}

					createdMaterials.push( material );

				}

				// Create mesh

				let mesh;

				if ( createdMaterials.length > 1 ) {

					for ( let mi = 0, miLen = materials.length; mi < miLen; mi ++ ) {

						const sourceMaterial = materials[ mi ];
						buffergeometry.addGroup( sourceMaterial.groupStart, sourceMaterial.groupCount, mi );

					}

					if ( isLine ) {

						mesh = new LineSegments( buffergeometry, createdMaterials );

					} else if ( isPoints ) {

						mesh = new Points( buffergeometry, createdMaterials );

					} else {

						mesh = new Mesh$4( buffergeometry, createdMaterials );

					}

				} else {

					if ( isLine ) {

						mesh = new LineSegments( buffergeometry, createdMaterials[ 0 ] );

					} else if ( isPoints ) {

						mesh = new Points( buffergeometry, createdMaterials[ 0 ] );

					} else {

						mesh = new Mesh$4( buffergeometry, createdMaterials[ 0 ] );

					}

				}

				mesh.name = object.name;

				container.add( mesh );

			}

		} else {

			// if there is only the default parser state object with no geometry data, interpret data as point cloud

			if ( state.vertices.length > 0 ) {

				const material = new PointsMaterial( { size: 1, sizeAttenuation: false } );

				const buffergeometry = new BufferGeometry$3();

				buffergeometry.setAttribute( 'position', new Float32BufferAttribute$1( state.vertices, 3 ) );

				if ( state.colors.length > 0 && state.colors[ 0 ] !== undefined ) {

					buffergeometry.setAttribute( 'color', new Float32BufferAttribute$1( state.colors, 3 ) );
					material.vertexColors = true;

				}

				const points = new Points( buffergeometry, material );
				container.add( points );

			}

		}

		return container;

	}

}

// @deprecated, r180

class RGBELoader extends HDRLoader {

	constructor( manager ) {

		console.warn( 'RGBELoader has been deprecated. Please use HDRLoader instead.' );
		super( manager );

	}

}

const {Color: Color$4,Matrix4: Matrix4$2,Mesh: Mesh$3,Plane,ShaderMaterial: ShaderMaterial$3,UniformsUtils: UniformsUtils$1,Vector3: Vector3$3,Vector4: Vector4$2,WebGLRenderTarget,HalfFloatType: HalfFloatType$2} = await importShared('three');


/**
 * Can be used to create a flat, reflective surface like a mirror.
 *
 * Note that this class can only be used with {@link WebGLRenderer}.
 * When using {@link WebGPURenderer}, use {@link ReflectorNode}.
 *
 * ```js
 * const geometry = new THREE.PlaneGeometry( 100, 100 );
 *
 * const reflector = new Reflector( geometry, {
 * 	clipBias: 0.003,
 * 	textureWidth: window.innerWidth * window.devicePixelRatio,
 * 	textureHeight: window.innerHeight * window.devicePixelRatio,
 * 	color: 0xc1cbcb
 * } );
 *
 * scene.add( reflector );
 * ```
 *
 * @augments Mesh
 * @three_import import { Reflector } from 'three/addons/objects/Reflector.js';
 */
class Reflector extends Mesh$3 {

	/**
	 * Constructs a new reflector.
	 *
	 * @param {BufferGeometry} geometry - The reflector's geometry.
	 * @param {Reflector~Options} [options] - The configuration options.
	 */
	constructor( geometry, options = {} ) {

		super( geometry );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isReflector = true;

		this.type = 'Reflector';

		/**
		 * Whether to force an update, no matter if the reflector
		 * is in view or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.forceUpdate = false;

		/**
		 * Weak map for managing reflection cameras.
		 *
		 * @private
		 * @type {WeakMap<Camera, Camera>}
		 */
		this._reflectionCameras = new WeakMap();

		const scope = this;

		const color = ( options.color !== undefined ) ? new Color$4( options.color ) : new Color$4( 0x7F7F7F );
		const textureWidth = options.textureWidth || 512;
		const textureHeight = options.textureHeight || 512;
		const clipBias = options.clipBias || 0;
		const shader = options.shader || Reflector.ReflectorShader;
		const multisample = ( options.multisample !== undefined ) ? options.multisample : 4;

		//

		const reflectorPlane = new Plane();
		const normal = new Vector3$3();
		const reflectorWorldPosition = new Vector3$3();
		const cameraWorldPosition = new Vector3$3();
		const rotationMatrix = new Matrix4$2();
		const lookAtPosition = new Vector3$3( 0, 0, -1 );
		const clipPlane = new Vector4$2();

		const view = new Vector3$3();
		const target = new Vector3$3();
		const q = new Vector4$2();

		const textureMatrix = new Matrix4$2();

		const renderTarget = new WebGLRenderTarget( textureWidth, textureHeight, { samples: multisample, type: HalfFloatType$2 } );

		const material = new ShaderMaterial$3( {
			name: ( shader.name !== undefined ) ? shader.name : 'unspecified',
			uniforms: UniformsUtils$1.clone( shader.uniforms ),
			fragmentShader: shader.fragmentShader,
			vertexShader: shader.vertexShader
		} );

		material.uniforms[ 'tDiffuse' ].value = renderTarget.texture;
		material.uniforms[ 'color' ].value = color;
		material.uniforms[ 'textureMatrix' ].value = textureMatrix;

		this.material = material;

		this.onBeforeRender = function ( renderer, scene, camera ) {

			const reflectionCamera = this.getReflectionCamera( camera );

			reflectorWorldPosition.setFromMatrixPosition( scope.matrixWorld );
			cameraWorldPosition.setFromMatrixPosition( camera.matrixWorld );

			rotationMatrix.extractRotation( scope.matrixWorld );

			normal.set( 0, 0, 1 );
			normal.applyMatrix4( rotationMatrix );

			view.subVectors( reflectorWorldPosition, cameraWorldPosition );

			// Avoid rendering when reflector is facing away unless forcing an update
			const isFacingAway = view.dot( normal ) > 0;

			if ( isFacingAway === true && this.forceUpdate === false ) return;

			view.reflect( normal ).negate();
			view.add( reflectorWorldPosition );

			rotationMatrix.extractRotation( camera.matrixWorld );

			lookAtPosition.set( 0, 0, -1 );
			lookAtPosition.applyMatrix4( rotationMatrix );
			lookAtPosition.add( cameraWorldPosition );

			target.subVectors( reflectorWorldPosition, lookAtPosition );
			target.reflect( normal ).negate();
			target.add( reflectorWorldPosition );

			reflectionCamera.position.copy( view );
			reflectionCamera.up.set( 0, 1, 0 );
			reflectionCamera.up.applyMatrix4( rotationMatrix );
			reflectionCamera.up.reflect( normal );
			reflectionCamera.lookAt( target );

			reflectionCamera.far = camera.far; // Used in WebGLBackground

			reflectionCamera.updateMatrixWorld();
			reflectionCamera.projectionMatrix.copy( camera.projectionMatrix );

			// The reflection is mirrored horizontally, so the view offset must be mirrored as well.

			reflectionCamera.projectionMatrix.elements[ 8 ] *= -1;
			reflectionCamera.projectionMatrix.elements[ 12 ] *= -1;

			// Update the texture matrix
			textureMatrix.set(
				0.5, 0.0, 0.0, 0.5,
				0.0, 0.5, 0.0, 0.5,
				0.0, 0.0, 0.5, 0.5,
				0.0, 0.0, 0.0, 1.0
			);
			textureMatrix.multiply( reflectionCamera.projectionMatrix );
			textureMatrix.multiply( reflectionCamera.matrixWorldInverse );
			textureMatrix.multiply( scope.matrixWorld );

			// Now update projection matrix with new clip plane, implementing code from: http://www.terathon.com/code/oblique.html
			// Paper explaining this technique: http://www.terathon.com/lengyel/Lengyel-Oblique.pdf
			reflectorPlane.setFromNormalAndCoplanarPoint( normal, reflectorWorldPosition );
			reflectorPlane.applyMatrix4( reflectionCamera.matrixWorldInverse );

			clipPlane.set( reflectorPlane.normal.x, reflectorPlane.normal.y, reflectorPlane.normal.z, reflectorPlane.constant );

			const projectionMatrix = reflectionCamera.projectionMatrix;

			if ( reflectionCamera.isOrthographicCamera ) {

				q.x = ( Math.sign( clipPlane.x ) + projectionMatrix.elements[ 8 ] ) / projectionMatrix.elements[ 0 ];
				q.y = ( Math.sign( clipPlane.y ) + projectionMatrix.elements[ 9 ] ) / projectionMatrix.elements[ 5 ];
				q.z = - camera.far; // actual view-space z at the far plane, no normalization needed
				q.w = 1.0; // w_clip = 1 in orthographic (no perspective division)

			} else {

				q.x = ( Math.sign( clipPlane.x ) + projectionMatrix.elements[ 8 ] ) / projectionMatrix.elements[ 0 ];
				q.y = ( Math.sign( clipPlane.y ) + projectionMatrix.elements[ 9 ] ) / projectionMatrix.elements[ 5 ];
				q.z = -1;
				q.w = ( 1.0 + projectionMatrix.elements[ 10 ] ) / projectionMatrix.elements[ 14 ];

			}

			// Calculate the scaled plane vector
			clipPlane.multiplyScalar( 2.0 / clipPlane.dot( q ) );

			// Replacing the third row of the projection matrix
			projectionMatrix.elements[ 2 ] = clipPlane.x;
			projectionMatrix.elements[ 6 ] = clipPlane.y;

			if ( reflectionCamera.isOrthographicCamera ) {

				// For orthographic cameras, w_clip = 1 always (no perspective division),
				// so the -1 near-plane offset must go into the constant term (elements[14])
				// rather than the z coefficient (elements[10]).
				projectionMatrix.elements[ 10 ] = clipPlane.z - clipBias;
				projectionMatrix.elements[ 14 ] = clipPlane.w - 1.0;

			} else {

				projectionMatrix.elements[ 10 ] = clipPlane.z + 1.0 - clipBias;
				projectionMatrix.elements[ 14 ] = clipPlane.w;

			}

			// Render
			scope.visible = false;

			const currentRenderTarget = renderer.getRenderTarget();

			const currentXrEnabled = renderer.xr.enabled;
			const currentShadowAutoUpdate = renderer.shadowMap.autoUpdate;

			renderer.xr.enabled = false; // Avoid camera modification
			renderer.shadowMap.autoUpdate = false; // Avoid re-computing shadows

			renderer.setRenderTarget( renderTarget );

			renderer.state.buffers.depth.setMask( true ); // make sure the depth buffer is writable so it can be properly cleared, see #18897

			if ( renderer.autoClear === false ) renderer.clear();
			renderer.render( scene, reflectionCamera );

			renderer.xr.enabled = currentXrEnabled;
			renderer.shadowMap.autoUpdate = currentShadowAutoUpdate;

			renderer.setRenderTarget( currentRenderTarget );

			// Restore viewport

			const viewport = camera.viewport;

			if ( viewport !== undefined ) {

				renderer.state.viewport( viewport );

			}

			scope.visible = true;
			this.forceUpdate = false;

		};

		/**
		 * Returns the reflector's internal render target.
		 *
		 * @return {WebGLRenderTarget} The internal render target
		 */
		this.getRenderTarget = function () {

			return renderTarget;

		};

		/**
		 * Frees the GPU-related resources allocated by this instance. Call this
		 * method whenever this instance is no longer used in your app.
		 */
		this.dispose = function () {

			renderTarget.dispose();
			scope.material.dispose();

		};

		/**
		 * Returns a reflection camera for the given camera. The reflection camera is used to
		 * render the scene from the reflector's view so correct reflections can be produced.
		 *
		 * @param {Camera} camera - The scene's camera.
		 * @return {Camera} The corresponding reflection camera.
		 */
		this.getReflectionCamera = function ( camera ) {

			let reflectionCamera = this._reflectionCameras.get( camera );

			if ( reflectionCamera === undefined ) {

				reflectionCamera = camera.clone();

				this._reflectionCameras.set( camera, reflectionCamera );

			}

			return reflectionCamera;

		};

	}

}

Reflector.ReflectorShader = {

	name: 'ReflectorShader',

	uniforms: {

		'color': {
			value: null
		},

		'tDiffuse': {
			value: null
		},

		'textureMatrix': {
			value: null
		}

	},

	vertexShader: /* glsl */`
		uniform mat4 textureMatrix;
		varying vec4 vUv;

		#include <common>
		#include <logdepthbuf_pars_vertex>

		void main() {

			vUv = textureMatrix * vec4( position, 1.0 );

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

			#include <logdepthbuf_vertex>

		}`,

	fragmentShader: /* glsl */`
		uniform vec3 color;
		uniform sampler2D tDiffuse;
		varying vec4 vUv;

		#include <logdepthbuf_pars_fragment>

		float blendOverlay( float base, float blend ) {

			return( base < 0.5 ? ( 2.0 * base * blend ) : ( 1.0 - 2.0 * ( 1.0 - base ) * ( 1.0 - blend ) ) );

		}

		vec3 blendOverlay( vec3 base, vec3 blend ) {

			return vec3( blendOverlay( base.r, blend.r ), blendOverlay( base.g, blend.g ), blendOverlay( base.b, blend.b ) );

		}

		void main() {

			#include <logdepthbuf_fragment>

			vec4 base = texture2DProj( tDiffuse, vUv );
			gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>

		}`
};

/*!
 * @pixiv/three-vrm 3.5.5; generated by scripts/prepare-readable-three-vrm.mjs.
 * Original lib/three-vrm.module.js SHA-256: bfc0f3bd49ee5b706b3055d366759e881f20dee32be344c4c8f586600f223434
 * Verified private compiler bindings have descriptive names; constructor names are retained.
 * Rendering, loading, public exports, and third-party license notices are unchanged.
 * Compiler raw source only; the shared runtime imports the official npm package.
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * 
 * MIT License
 * 
 * Permission is hereby granted, free of charge, to any person obtaining
 * a copy of this software and associated documentation files (the
 * "Software"), to deal in the Software without restriction, including
 * without limitation the rights to use, copy, modify, merge, publish,
 * distribute, sublicense, and/or sell copies of the Software, and to
 * permit persons to whom the Software is furnished to do so, subject to
 * the following conditions:
 * 
 * The above copyright notice and this permission notice shall be
 * included in all copies or substantial portions of the Software.
 * 
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
 * EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
 * MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
 * LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
 * OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
 * WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
/*!
 * @pixiv/three-vrm v3.5.5
 * VRM file loader for three.js.
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};

// ../three-vrm-core/lib/three-vrm-core.module.js
const THREE = await importShared('three');

const THREE4 = await importShared('three');

const THREE2 = await importShared('three');

const THREE3 = await importShared('three');

const THREE5 = await importShared('three');

const THREE6 = await importShared('three');

const THREE7 = await importShared('three');

const THREE8 = await importShared('three');

const THREE11 = await importShared('three');

const THREE9 = await importShared('three');

const THREE10 = await importShared('three');

const THREE13 = await importShared('three');

const THREE12 = await importShared('three');

const THREE14 = await importShared('three');

const THREE15 = await importShared('three');

const THREE16 = await importShared('three');

var __async2 = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};
var VRMExpression = class extends THREE.Object3D {
  constructor(expressionName) {
    super();
    this.weight = 0;
    this.isBinary = false;
    this.overrideBlink = "none";
    this.overrideLookAt = "none";
    this.overrideMouth = "none";
    this._binds = [];
    this.name = `VRMExpression_${expressionName}`;
    this.expressionName = expressionName;
    this.type = "VRMExpression";
    this.visible = false;
  }
  /**
   * Binds that this expression influences.
   */
  get binds() {
    return this._binds;
  }
  /**
   * A value represents how much it should override blink expressions.
   * `0.0` == no override at all, `1.0` == completely block the expressions.
   */
  get overrideBlinkAmount() {
    if (this.overrideBlink === "block") {
      return 0 < this.outputWeight ? 1 : 0;
    } else if (this.overrideBlink === "blend") {
      return this.outputWeight;
    } else {
      return 0;
    }
  }
  /**
   * A value represents how much it should override lookAt expressions.
   * `0.0` == no override at all, `1.0` == completely block the expressions.
   */
  get overrideLookAtAmount() {
    if (this.overrideLookAt === "block") {
      return 0 < this.outputWeight ? 1 : 0;
    } else if (this.overrideLookAt === "blend") {
      return this.outputWeight;
    } else {
      return 0;
    }
  }
  /**
   * A value represents how much it should override mouth expressions.
   * `0.0` == no override at all, `1.0` == completely block the expressions.
   */
  get overrideMouthAmount() {
    if (this.overrideMouth === "block") {
      return 0 < this.outputWeight ? 1 : 0;
    } else if (this.overrideMouth === "blend") {
      return this.outputWeight;
    } else {
      return 0;
    }
  }
  /**
   * An output weight of this expression, considering the {@link isBinary}.
   */
  get outputWeight() {
    if (this.isBinary) {
      return this.weight > 0.5 ? 1 : 0;
    }
    return this.weight;
  }
  /**
   * Add an expression bind to the expression.
   *
   * @param bind A bind to add
   */
  addBind(bind) {
    this._binds.push(bind);
  }
  /**
   * Delete an expression bind from the expression.
   *
   * @param bind A bind to delete
   */
  deleteBind(bind) {
    const index = this._binds.indexOf(bind);
    if (index >= 0) {
      this._binds.splice(index, 1);
    }
  }
  /**
   * Apply weight to every assigned blend shapes.
   * Should be called every frame.
   */
  applyWeight(options) {
    var _a;
    let actualWeight = this.outputWeight;
    actualWeight *= (_a = options == null ? void 0 : options.multiplier) != null ? _a : 1;
    if (this.isBinary && actualWeight < 1) {
      actualWeight = 0;
    }
    this._binds.forEach((bind) => bind.applyWeight(actualWeight));
  }
  /**
   * Clear previously assigned blend shapes.
   */
  clearAppliedWeight() {
    this._binds.forEach((bind) => bind.clearAppliedWeight());
  }
};
function extractPrimitivesInternal(gltf, nodeIndex, node) {
  var _a, _b;
  const json = gltf.parser.json;
  const schemaNode = (_a = json.nodes) == null ? void 0 : _a[nodeIndex];
  if (schemaNode == null) {
    console.warn(`extractPrimitivesInternal: Attempt to use nodes[${nodeIndex}] of glTF but the node doesn't exist`);
    return null;
  }
  const meshIndex = schemaNode.mesh;
  if (meshIndex == null) {
    return null;
  }
  const schemaMesh = (_b = json.meshes) == null ? void 0 : _b[meshIndex];
  if (schemaMesh == null) {
    console.warn(`extractPrimitivesInternal: Attempt to use meshes[${meshIndex}] of glTF but the mesh doesn't exist`);
    return null;
  }
  const primitiveCount = schemaMesh.primitives.length;
  const primitives = [];
  node.traverse((object) => {
    if (primitives.length < primitiveCount) {
      if (object.isMesh) {
        primitives.push(object);
      }
    }
  });
  return primitives;
}
function gltfExtractPrimitivesFromNode(gltf, nodeIndex) {
  return __async2(this, null, function* () {
    const node = yield gltf.parser.getDependency("node", nodeIndex);
    return extractPrimitivesInternal(gltf, nodeIndex, node);
  });
}
function gltfExtractPrimitivesFromNodes(gltf) {
  return __async2(this, null, function* () {
    const nodes = yield gltf.parser.getDependencies("node");
    const map = /* @__PURE__ */ new Map();
    nodes.forEach((node, index) => {
      const result = extractPrimitivesInternal(gltf, index, node);
      if (result != null) {
        map.set(index, result);
      }
    });
    return map;
  });
}
var VRMExpressionPresetName = {
  Aa: "aa",
  Ih: "ih",
  Ou: "ou",
  Ee: "ee",
  Oh: "oh",
  Blink: "blink",
  Happy: "happy",
  Angry: "angry",
  Sad: "sad",
  Relaxed: "relaxed",
  LookUp: "lookUp",
  Surprised: "surprised",
  LookDown: "lookDown",
  LookLeft: "lookLeft",
  LookRight: "lookRight",
  BlinkLeft: "blinkLeft",
  BlinkRight: "blinkRight",
  Neutral: "neutral"
};
function saturate(value) {
  return Math.max(Math.min(value, 1), 0);
}
var VRMExpressionManager = class vrmClassVRMExpressionManager {
  /**
   * Create a new {@link VRMExpressionManager}.
   */
  constructor() {
    this.blinkExpressionNames = ["blink", "blinkLeft", "blinkRight"];
    this.lookAtExpressionNames = ["lookLeft", "lookRight", "lookUp", "lookDown"];
    this.mouthExpressionNames = ["aa", "ee", "ih", "oh", "ou"];
    this._expressions = [];
    this._expressionMap = {};
  }
  get expressions() {
    return this._expressions.concat();
  }
  get expressionMap() {
    return Object.assign({}, this._expressionMap);
  }
  /**
   * A map from name to expression, but excluding custom expressions.
   */
  get presetExpressionMap() {
    const result = {};
    const presetNameSet = new Set(Object.values(VRMExpressionPresetName));
    Object.entries(this._expressionMap).forEach(([name, expression]) => {
      if (presetNameSet.has(name)) {
        result[name] = expression;
      }
    });
    return result;
  }
  /**
   * A map from name to expression, but excluding preset expressions.
   */
  get customExpressionMap() {
    const result = {};
    const presetNameSet = new Set(Object.values(VRMExpressionPresetName));
    Object.entries(this._expressionMap).forEach(([name, expression]) => {
      if (!presetNameSet.has(name)) {
        result[name] = expression;
      }
    });
    return result;
  }
  /**
   * Copy the given {@link VRMExpressionManager} into this one.
   * @param source The {@link VRMExpressionManager} you want to copy
   * @returns this
   */
  copy(source) {
    const expressions = this._expressions.concat();
    expressions.forEach((expression) => {
      this.unregisterExpression(expression);
    });
    source._expressions.forEach((expression) => {
      this.registerExpression(expression);
    });
    this.blinkExpressionNames = source.blinkExpressionNames.concat();
    this.lookAtExpressionNames = source.lookAtExpressionNames.concat();
    this.mouthExpressionNames = source.mouthExpressionNames.concat();
    return this;
  }
  /**
   * Returns a clone of this {@link VRMExpressionManager}.
   * @returns Copied {@link VRMExpressionManager}
   */
  clone() {
    return new vrmClassVRMExpressionManager().copy(this);
  }
  /**
   * Return a registered expression.
   * If it cannot find an expression, it will return `null` instead.
   *
   * @param name Name or preset name of the expression
   */
  getExpression(name) {
    var _a;
    return (_a = this._expressionMap[name]) != null ? _a : null;
  }
  /**
   * Register an expression.
   *
   * @param expression {@link VRMExpression} that describes the expression
   */
  registerExpression(expression) {
    this._expressions.push(expression);
    this._expressionMap[expression.expressionName] = expression;
  }
  /**
   * Unregister an expression.
   *
   * @param expression The expression you want to unregister
   */
  unregisterExpression(expression) {
    const index = this._expressions.indexOf(expression);
    if (index === -1) {
      console.warn("VRMExpressionManager: The specified expressions is not registered");
    }
    this._expressions.splice(index, 1);
    delete this._expressionMap[expression.expressionName];
  }
  /**
   * Get the current weight of the specified expression.
   * If it doesn't have an expression of given name, it will return `null` instead.
   *
   * @param name Name of the expression
   */
  getValue(name) {
    var _a;
    const expression = this.getExpression(name);
    return (_a = expression == null ? void 0 : expression.weight) != null ? _a : null;
  }
  /**
   * Set a weight to the specified expression.
   *
   * @param name Name of the expression
   * @param weight Weight
   */
  setValue(name, weight) {
    const expression = this.getExpression(name);
    if (expression) {
      expression.weight = saturate(weight);
    }
  }
  /**
   * Reset weights of all expressions to `0.0`.
   */
  resetValues() {
    this._expressions.forEach((expression) => {
      expression.weight = 0;
    });
  }
  /**
   * Get a track name of specified expression.
   * This track name is needed to manipulate its expression via keyframe animations.
   *
   * @example Manipulate an expression using keyframe animation
   * ```js
   * const trackName = vrm.expressionManager.getExpressionTrackName( 'blink' );
   * const track = new THREE.NumberKeyframeTrack(
   *   name,
   *   [ 0.0, 0.5, 1.0 ], // times
   *   [ 0.0, 1.0, 0.0 ] // values
   * );
   *
   * const clip = new THREE.AnimationClip(
   *   'blink', // name
   *   1.0, // duration
   *   [ track ] // tracks
   * );
   *
   * const mixer = new THREE.AnimationMixer( vrm.scene );
   * const action = mixer.clipAction( clip );
   * action.play();
   * ```
   *
   * @param name Name of the expression
   */
  getExpressionTrackName(name) {
    const expression = this.getExpression(name);
    return expression ? `${expression.name}.weight` : null;
  }
  /**
   * Update every expressions.
   */
  update() {
    const weightMultipliers = this._calculateWeightMultipliers();
    this._expressions.forEach((expression) => {
      expression.clearAppliedWeight();
    });
    this._expressions.forEach((expression) => {
      let multiplier = 1;
      const name = expression.expressionName;
      if (this.blinkExpressionNames.indexOf(name) !== -1) {
        multiplier *= weightMultipliers.blink;
      }
      if (this.lookAtExpressionNames.indexOf(name) !== -1) {
        multiplier *= weightMultipliers.lookAt;
      }
      if (this.mouthExpressionNames.indexOf(name) !== -1) {
        multiplier *= weightMultipliers.mouth;
      }
      expression.applyWeight({ multiplier });
    });
  }
  /**
   * Calculate sum of override amounts to see how much we should multiply weights of certain expressions.
   */
  _calculateWeightMultipliers() {
    let blink = 1;
    let lookAt = 1;
    let mouth = 1;
    this._expressions.forEach((expression) => {
      blink -= expression.overrideBlinkAmount;
      lookAt -= expression.overrideLookAtAmount;
      mouth -= expression.overrideMouthAmount;
    });
    blink = Math.max(0, blink);
    lookAt = Math.max(0, lookAt);
    mouth = Math.max(0, mouth);
    return { blink, lookAt, mouth };
  }
};
Object.defineProperty(VRMExpressionManager, "name", { value: "_VRMExpressionManager", configurable: true });
var VRMExpressionMaterialColorType = {
  Color: "color",
  EmissionColor: "emissionColor",
  ShadeColor: "shadeColor",
  MatcapColor: "matcapColor",
  RimColor: "rimColor",
  OutlineColor: "outlineColor"
};
var v0ExpressionMaterialColorMap = {
  _Color: VRMExpressionMaterialColorType.Color,
  _EmissionColor: VRMExpressionMaterialColorType.EmissionColor,
  _ShadeColor: VRMExpressionMaterialColorType.ShadeColor,
  _RimColor: VRMExpressionMaterialColorType.RimColor,
  _OutlineColor: VRMExpressionMaterialColorType.OutlineColor
};
var _color = new THREE2.Color();
var vrmBindingVRMExpressionMaterialColorBind = class vrmClassVRMExpressionMaterialColorBind2 {
  constructor({
    material,
    type,
    targetValue,
    targetAlpha
  }) {
    this.material = material;
    this.type = type;
    this.targetValue = targetValue;
    this.targetAlpha = targetAlpha != null ? targetAlpha : 1;
    const color = this._initColorBindState();
    const alpha = this._initAlphaBindState();
    this._state = { color, alpha };
  }
  applyWeight(weight) {
    const { color, alpha } = this._state;
    if (color != null) {
      const { propertyName, deltaValue } = color;
      const target = this.material[propertyName];
      if (target != void 0) {
        target.add(_color.copy(deltaValue).multiplyScalar(weight));
      }
    }
    if (alpha != null) {
      const { propertyName, deltaValue } = alpha;
      const target = this.material[propertyName];
      if (target != void 0) {
        this.material[propertyName] += deltaValue * weight;
      }
    }
  }
  clearAppliedWeight() {
    const { color, alpha } = this._state;
    if (color != null) {
      const { propertyName, initialValue } = color;
      const target = this.material[propertyName];
      if (target != void 0) {
        target.copy(initialValue);
      }
    }
    if (alpha != null) {
      const { propertyName, initialValue } = alpha;
      const target = this.material[propertyName];
      if (target != void 0) {
        this.material[propertyName] = initialValue;
      }
    }
  }
  _initColorBindState() {
    var _a, _b, _c;
    const { material, type, targetValue } = this;
    const propertyNameMap = this._getPropertyNameMap();
    const propertyName = (_b = (_a = propertyNameMap == null ? void 0 : propertyNameMap[type]) == null ? void 0 : _a[0]) != null ? _b : null;
    if (propertyName == null) {
      console.warn(
        `Tried to add a material color bind to the material ${(_c = material.name) != null ? _c : "(no name)"}, the type ${type} but the material or the type is not supported.`
      );
      return null;
    }
    const target = material[propertyName];
    const initialValue = target.clone();
    const deltaValue = new THREE2.Color(
      targetValue.r - initialValue.r,
      targetValue.g - initialValue.g,
      targetValue.b - initialValue.b
    );
    return { propertyName, initialValue, deltaValue };
  }
  _initAlphaBindState() {
    var _a, _b, _c;
    const { material, type, targetAlpha } = this;
    const propertyNameMap = this._getPropertyNameMap();
    const propertyName = (_b = (_a = propertyNameMap == null ? void 0 : propertyNameMap[type]) == null ? void 0 : _a[1]) != null ? _b : null;
    if (propertyName == null && targetAlpha !== 1) {
      console.warn(
        `Tried to add a material alpha bind to the material ${(_c = material.name) != null ? _c : "(no name)"}, the type ${type} but the material or the type does not support alpha.`
      );
      return null;
    }
    if (propertyName == null) {
      return null;
    }
    const initialValue = material[propertyName];
    const deltaValue = targetAlpha - initialValue;
    return { propertyName, initialValue, deltaValue };
  }
  _getPropertyNameMap() {
    var _a, _b;
    return (_b = (_a = Object.entries(vrmClassVRMExpressionMaterialColorBind2._propertyNameMapMap).find(([distinguisher]) => {
      return this.material[distinguisher] === true;
    })) == null ? void 0 : _a[1]) != null ? _b : null;
  }
};
Object.defineProperty(vrmBindingVRMExpressionMaterialColorBind, "name", { value: "_VRMExpressionMaterialColorBind2", configurable: true });
vrmBindingVRMExpressionMaterialColorBind._propertyNameMapMap = {
  isMeshStandardMaterial: {
    color: ["color", "opacity"],
    emissionColor: ["emissive", null]
  },
  isMeshBasicMaterial: {
    color: ["color", "opacity"]
  },
  isMToonMaterial: {
    color: ["color", "opacity"],
    emissionColor: ["emissive", null],
    outlineColor: ["outlineColorFactor", null],
    matcapColor: ["matcapFactor", null],
    rimColor: ["parametricRimColorFactor", null],
    shadeColor: ["shadeColorFactor", null]
  }
};
var VRMExpressionMaterialColorBind = vrmBindingVRMExpressionMaterialColorBind;
var VRMExpressionMorphTargetBind = class {
  constructor({
    primitives,
    index,
    weight
  }) {
    this.primitives = primitives;
    this.index = index;
    this.weight = weight;
  }
  applyWeight(weight) {
    this.primitives.forEach((mesh) => {
      var _a;
      if (((_a = mesh.morphTargetInfluences) == null ? void 0 : _a[this.index]) != null) {
        mesh.morphTargetInfluences[this.index] += this.weight * weight;
      }
    });
  }
  clearAppliedWeight() {
    this.primitives.forEach((mesh) => {
      var _a;
      if (((_a = mesh.morphTargetInfluences) == null ? void 0 : _a[this.index]) != null) {
        mesh.morphTargetInfluences[this.index] = 0;
      }
    });
  }
};
var _v2 = new THREE3.Vector2();
var vrmBindingVRMExpressionTextureTransformBind = class vrmClassVRMExpressionTextureTransformBind2 {
  constructor({
    material,
    scale,
    offset
  }) {
    var _a, _b;
    this.material = material;
    this.scale = scale;
    this.offset = offset;
    const propertyNames = (_a = Object.entries(vrmClassVRMExpressionTextureTransformBind2._propertyNamesMap).find(
      ([distinguisher]) => {
        return material[distinguisher] === true;
      }
    )) == null ? void 0 : _a[1];
    if (propertyNames == null) {
      console.warn(
        `Tried to add a texture transform bind to the material ${(_b = material.name) != null ? _b : "(no name)"} but the material is not supported.`
      );
      this._properties = [];
    } else {
      this._properties = [];
      propertyNames.forEach((propertyName) => {
        var _a2;
        const texture = (_a2 = material[propertyName]) == null ? void 0 : _a2.clone();
        if (!texture) {
          return null;
        }
        material[propertyName] = texture;
        const initialOffset = texture.offset.clone();
        const initialScale = texture.repeat.clone();
        const deltaOffset = offset.clone().sub(initialOffset);
        const deltaScale = scale.clone().sub(initialScale);
        this._properties.push({
          name: propertyName,
          initialOffset,
          deltaOffset,
          initialScale,
          deltaScale
        });
      });
    }
  }
  applyWeight(weight) {
    this._properties.forEach((property) => {
      const target = this.material[property.name];
      if (target === void 0) {
        return;
      }
      target.offset.add(_v2.copy(property.deltaOffset).multiplyScalar(weight));
      target.repeat.add(_v2.copy(property.deltaScale).multiplyScalar(weight));
    });
  }
  clearAppliedWeight() {
    this._properties.forEach((property) => {
      const target = this.material[property.name];
      if (target === void 0) {
        return;
      }
      target.offset.copy(property.initialOffset);
      target.repeat.copy(property.initialScale);
    });
  }
};
Object.defineProperty(vrmBindingVRMExpressionTextureTransformBind, "name", { value: "_VRMExpressionTextureTransformBind2", configurable: true });
vrmBindingVRMExpressionTextureTransformBind._propertyNamesMap = {
  isMeshStandardMaterial: [
    "map",
    "emissiveMap",
    "bumpMap",
    "normalMap",
    "displacementMap",
    "roughnessMap",
    "metalnessMap",
    "alphaMap"
  ],
  isMeshBasicMaterial: ["map", "specularMap", "alphaMap"],
  isMToonMaterial: [
    "map",
    "normalMap",
    "emissiveMap",
    "shadeMultiplyTexture",
    "rimMultiplyTexture",
    "outlineWidthMultiplyTexture",
    "uvAnimationMaskTexture"
  ]
};
var VRMExpressionTextureTransformBind = vrmBindingVRMExpressionTextureTransformBind;
var POSSIBLE_SPEC_VERSIONS = /* @__PURE__ */ new Set(["1.0", "1.0-beta"]);
var vrmBindingVRMExpressionLoaderPlugin = class vrmClassVRMExpressionLoaderPlugin2 {
  get name() {
    return "VRMExpressionLoaderPlugin";
  }
  constructor(parser) {
    this.parser = parser;
  }
  afterRoot(gltf) {
    return __async2(this, null, function* () {
      gltf.userData.vrmExpressionManager = yield this._import(gltf);
    });
  }
  /**
   * Import a {@link VRMExpressionManager} from a VRM.
   *
   * @param gltf A parsed result of GLTF taken from GLTFLoader
   */
  _import(gltf) {
    return __async2(this, null, function* () {
      const v1Result = yield this._v1Import(gltf);
      if (v1Result) {
        return v1Result;
      }
      const v0Result = yield this._v0Import(gltf);
      if (v0Result) {
        return v0Result;
      }
      return null;
    });
  }
  _v1Import(gltf) {
    return __async2(this, null, function* () {
      var _a, _b;
      const json = this.parser.json;
      const isVRMUsed = ((_a = json.extensionsUsed) == null ? void 0 : _a.indexOf("VRMC_vrm")) !== -1;
      if (!isVRMUsed) {
        return null;
      }
      const extension = (_b = json.extensions) == null ? void 0 : _b["VRMC_vrm"];
      if (!extension) {
        return null;
      }
      const specVersion = extension.specVersion;
      if (!POSSIBLE_SPEC_VERSIONS.has(specVersion)) {
        console.warn(`VRMExpressionLoaderPlugin: Unknown VRMC_vrm specVersion "${specVersion}"`);
        return null;
      }
      const schemaExpressions = extension.expressions;
      if (!schemaExpressions) {
        return null;
      }
      const presetNameSet = new Set(Object.values(VRMExpressionPresetName));
      const nameSchemaExpressionMap = /* @__PURE__ */ new Map();
      if (schemaExpressions.preset != null) {
        Object.entries(schemaExpressions.preset).forEach(([name, schemaExpression]) => {
          if (schemaExpression == null) {
            return;
          }
          if (!presetNameSet.has(name)) {
            console.warn(`VRMExpressionLoaderPlugin: Unknown preset name "${name}" detected. Ignoring the expression`);
            return;
          }
          nameSchemaExpressionMap.set(name, schemaExpression);
        });
      }
      if (schemaExpressions.custom != null) {
        Object.entries(schemaExpressions.custom).forEach(([name, schemaExpression]) => {
          if (presetNameSet.has(name)) {
            console.warn(
              `VRMExpressionLoaderPlugin: Custom expression cannot have preset name "${name}". Ignoring the expression`
            );
            return;
          }
          nameSchemaExpressionMap.set(name, schemaExpression);
        });
      }
      const manager = new VRMExpressionManager();
      yield Promise.all(
        Array.from(nameSchemaExpressionMap.entries()).map((_0) => __async2(this, [_0], function* ([name, schemaExpression]) {
          var _a2, _b2, _c, _d, _e, _f, _g;
          const expression = new VRMExpression(name);
          gltf.scene.add(expression);
          expression.isBinary = (_a2 = schemaExpression.isBinary) != null ? _a2 : false;
          expression.overrideBlink = (_b2 = schemaExpression.overrideBlink) != null ? _b2 : "none";
          expression.overrideLookAt = (_c = schemaExpression.overrideLookAt) != null ? _c : "none";
          expression.overrideMouth = (_d = schemaExpression.overrideMouth) != null ? _d : "none";
          (_e = schemaExpression.morphTargetBinds) == null ? void 0 : _e.forEach((bind) => __async2(this, null, function* () {
            var _a3;
            if (bind.node === void 0 || bind.index === void 0) {
              return;
            }
            const primitives = yield gltfExtractPrimitivesFromNode(gltf, bind.node);
            const morphTargetIndex = bind.index;
            if (!primitives.every(
              (primitive) => Array.isArray(primitive.morphTargetInfluences) && morphTargetIndex < primitive.morphTargetInfluences.length
            )) {
              console.warn(
                `VRMExpressionLoaderPlugin: ${schemaExpression.name} attempts to index morph #${morphTargetIndex} but not found.`
              );
              return;
            }
            expression.addBind(
              new VRMExpressionMorphTargetBind({
                primitives,
                index: morphTargetIndex,
                weight: (_a3 = bind.weight) != null ? _a3 : 1
              })
            );
          }));
          if (schemaExpression.materialColorBinds || schemaExpression.textureTransformBinds) {
            const gltfMaterials = [];
            gltf.scene.traverse((object) => {
              const material = object.material;
              if (material) {
                if (Array.isArray(material)) {
                  gltfMaterials.push(...material);
                } else {
                  gltfMaterials.push(material);
                }
              }
            });
            (_f = schemaExpression.materialColorBinds) == null ? void 0 : _f.forEach((bind) => __async2(this, null, function* () {
              const materials = gltfMaterials.filter((material) => {
                var _a3;
                const materialIndex = (_a3 = this.parser.associations.get(material)) == null ? void 0 : _a3.materials;
                return bind.material === materialIndex;
              });
              materials.forEach((material) => {
                expression.addBind(
                  new VRMExpressionMaterialColorBind({
                    material,
                    type: bind.type,
                    targetValue: new THREE4.Color().fromArray(bind.targetValue),
                    targetAlpha: bind.targetValue[3]
                  })
                );
              });
            }));
            (_g = schemaExpression.textureTransformBinds) == null ? void 0 : _g.forEach((bind) => __async2(this, null, function* () {
              const materials = gltfMaterials.filter((material) => {
                var _a3;
                const materialIndex = (_a3 = this.parser.associations.get(material)) == null ? void 0 : _a3.materials;
                return bind.material === materialIndex;
              });
              materials.forEach((material) => {
                var _a3, _b3;
                expression.addBind(
                  new VRMExpressionTextureTransformBind({
                    material,
                    offset: new THREE4.Vector2().fromArray((_a3 = bind.offset) != null ? _a3 : [0, 0]),
                    scale: new THREE4.Vector2().fromArray((_b3 = bind.scale) != null ? _b3 : [1, 1])
                  })
                );
              });
            }));
          }
          manager.registerExpression(expression);
        }))
      );
      return manager;
    });
  }
  _v0Import(gltf) {
    return __async2(this, null, function* () {
      var _a;
      const json = this.parser.json;
      const vrmExt = (_a = json.extensions) == null ? void 0 : _a.VRM;
      if (!vrmExt) {
        return null;
      }
      const schemaBlendShape = vrmExt.blendShapeMaster;
      if (!schemaBlendShape) {
        return null;
      }
      const manager = new VRMExpressionManager();
      const schemaBlendShapeGroups = schemaBlendShape.blendShapeGroups;
      if (!schemaBlendShapeGroups) {
        return manager;
      }
      const blendShapeNameSet = /* @__PURE__ */ new Set();
      yield Promise.all(
        schemaBlendShapeGroups.map((schemaGroup) => __async2(this, null, function* () {
          var _a2;
          const v0PresetName = schemaGroup.presetName;
          const v1PresetName = v0PresetName != null && vrmClassVRMExpressionLoaderPlugin2.v0v1PresetNameMap[v0PresetName] || null;
          const name = v1PresetName != null ? v1PresetName : schemaGroup.name;
          if (name == null) {
            console.warn("VRMExpressionLoaderPlugin: One of custom expressions has no name. Ignoring the expression");
            return;
          }
          if (blendShapeNameSet.has(name)) {
            console.warn(
              `VRMExpressionLoaderPlugin: An expression preset ${v0PresetName} has duplicated entries. Ignoring the expression`
            );
            return;
          }
          blendShapeNameSet.add(name);
          const expression = new VRMExpression(name);
          gltf.scene.add(expression);
          expression.isBinary = (_a2 = schemaGroup.isBinary) != null ? _a2 : false;
          if (schemaGroup.binds) {
            schemaGroup.binds.forEach((bind) => __async2(this, null, function* () {
              var _a3;
              if (bind.mesh === void 0 || bind.index === void 0) {
                return;
              }
              const nodesUsingMesh = [];
              (_a3 = json.nodes) == null ? void 0 : _a3.forEach((node, i) => {
                if (node.mesh === bind.mesh) {
                  nodesUsingMesh.push(i);
                }
              });
              if (nodesUsingMesh.length === 0) {
                console.warn(
                  `VRMExpressionLoaderPlugin: ${schemaGroup.name} attempts to bind a morph target to the mesh #${bind.mesh} but the mesh is not found or not used in the scene. Ignoring the bind.`
                );
                return;
              }
              const morphTargetIndex = bind.index;
              yield Promise.all(
                nodesUsingMesh.map((nodeIndex) => __async2(this, null, function* () {
                  var _a4;
                  const primitives = yield gltfExtractPrimitivesFromNode(gltf, nodeIndex);
                  if (!primitives.every(
                    (primitive) => Array.isArray(primitive.morphTargetInfluences) && morphTargetIndex < primitive.morphTargetInfluences.length
                  )) {
                    console.warn(
                      `VRMExpressionLoaderPlugin: ${schemaGroup.name} attempts to index ${morphTargetIndex}th morph but not found.`
                    );
                    return;
                  }
                  expression.addBind(
                    new VRMExpressionMorphTargetBind({
                      primitives,
                      index: morphTargetIndex,
                      weight: 0.01 * ((_a4 = bind.weight) != null ? _a4 : 100)
                      // narrowing the range from [ 0.0 - 100.0 ] to [ 0.0 - 1.0 ]
                    })
                  );
                }))
              );
            }));
          }
          const materialValues = schemaGroup.materialValues;
          if (materialValues && materialValues.length !== 0) {
            materialValues.forEach((materialValue) => {
              if (materialValue.materialName === void 0 || materialValue.propertyName === void 0 || materialValue.targetValue === void 0) {
                return;
              }
              const materials = [];
              gltf.scene.traverse((object) => {
                if (object.material) {
                  const material = object.material;
                  if (Array.isArray(material)) {
                    materials.push(
                      ...material.filter(
                        (mtl) => (mtl.name === materialValue.materialName || mtl.name === materialValue.materialName + " (Outline)") && materials.indexOf(mtl) === -1
                      )
                    );
                  } else if (material.name === materialValue.materialName && materials.indexOf(material) === -1) {
                    materials.push(material);
                  }
                }
              });
              const materialPropertyName = materialValue.propertyName;
              materials.forEach((material) => {
                if (materialPropertyName === "_MainTex_ST") {
                  const scale = new THREE4.Vector2(materialValue.targetValue[0], materialValue.targetValue[1]);
                  const offset = new THREE4.Vector2(materialValue.targetValue[2], materialValue.targetValue[3]);
                  offset.y = 1 - offset.y - scale.y;
                  expression.addBind(
                    new VRMExpressionTextureTransformBind({
                      material,
                      scale,
                      offset
                    })
                  );
                  return;
                }
                const materialColorType = v0ExpressionMaterialColorMap[materialPropertyName];
                if (materialColorType) {
                  expression.addBind(
                    new VRMExpressionMaterialColorBind({
                      material,
                      type: materialColorType,
                      targetValue: new THREE4.Color().fromArray(materialValue.targetValue),
                      targetAlpha: materialValue.targetValue[3]
                    })
                  );
                  return;
                }
                console.warn(materialPropertyName + " is not supported");
              });
            });
          }
          manager.registerExpression(expression);
        }))
      );
      return manager;
    });
  }
};
Object.defineProperty(vrmBindingVRMExpressionLoaderPlugin, "name", { value: "_VRMExpressionLoaderPlugin2", configurable: true });
vrmBindingVRMExpressionLoaderPlugin.v0v1PresetNameMap = {
  a: "aa",
  e: "ee",
  i: "ih",
  o: "oh",
  u: "ou",
  blink: "blink",
  joy: "happy",
  angry: "angry",
  sorrow: "sad",
  fun: "relaxed",
  lookup: "lookUp",
  lookdown: "lookDown",
  lookleft: "lookLeft",
  lookright: "lookRight",
  // eslint-disable-next-line @typescript-eslint/naming-convention
  blink_l: "blinkLeft",
  // eslint-disable-next-line @typescript-eslint/naming-convention
  blink_r: "blinkRight",
  neutral: "neutral"
};
var VRMExpressionLoaderPlugin = vrmBindingVRMExpressionLoaderPlugin;
var VRMExpressionOverrideType = {
  None: "none",
  Block: "block",
  Blend: "blend"
};
var vrmBindingVRMFirstPerson = class vrmClassVRMFirstPerson2 {
  /**
   * Create a new VRMFirstPerson object.
   *
   * @param humanoid A {@link VRMHumanoid}
   * @param meshAnnotations A {@link VRMFirstPersonMeshAnnotation}
   */
  constructor(humanoid, meshAnnotations) {
    this._firstPersonOnlyLayer = vrmClassVRMFirstPerson2.DEFAULT_FIRSTPERSON_ONLY_LAYER;
    this._thirdPersonOnlyLayer = vrmClassVRMFirstPerson2.DEFAULT_THIRDPERSON_ONLY_LAYER;
    this._initializedLayers = false;
    this.humanoid = humanoid;
    this.meshAnnotations = meshAnnotations;
  }
  /**
   * Copy the given {@link VRMFirstPerson} into this one.
   * {@link humanoid} must be same as the source one.
   * @param source The {@link VRMFirstPerson} you want to copy
   * @returns this
   */
  copy(source) {
    if (this.humanoid !== source.humanoid) {
      throw new Error("VRMFirstPerson: humanoid must be same in order to copy");
    }
    this.meshAnnotations = source.meshAnnotations.map((annotation) => ({
      meshes: annotation.meshes.concat(),
      type: annotation.type
    }));
    return this;
  }
  /**
   * Returns a clone of this {@link VRMFirstPerson}.
   * @returns Copied {@link VRMFirstPerson}
   */
  clone() {
    return new vrmClassVRMFirstPerson2(this.humanoid, this.meshAnnotations).copy(this);
  }
  /**
   * A camera layer represents `FirstPersonOnly` layer.
   * Note that **you must call {@link setup} first before you use the layer feature** or it does not work properly.
   *
   * The value is {@link DEFAULT_FIRSTPERSON_ONLY_LAYER} by default but you can change the layer by specifying via {@link setup} if you prefer.
   *
   * @see https://vrm.dev/en/univrm/api/univrm_use_firstperson/
   * @see https://threejs.org/docs/#api/en/core/Layers
   */
  get firstPersonOnlyLayer() {
    return this._firstPersonOnlyLayer;
  }
  /**
   * A camera layer represents `ThirdPersonOnly` layer.
   * Note that **you must call {@link setup} first before you use the layer feature** or it does not work properly.
   *
   * The value is {@link DEFAULT_THIRDPERSON_ONLY_LAYER} by default but you can change the layer by specifying via {@link setup} if you prefer.
   *
   * @see https://vrm.dev/en/univrm/api/univrm_use_firstperson/
   * @see https://threejs.org/docs/#api/en/core/Layers
   */
  get thirdPersonOnlyLayer() {
    return this._thirdPersonOnlyLayer;
  }
  /**
   * In this method, it assigns layers for every meshes based on mesh annotations.
   * You must call this method first before you use the layer feature.
   *
   * This is an equivalent of [VRMFirstPerson.Setup](https://github.com/vrm-c/UniVRM/blob/73a5bd8fcddaa2a7a8735099a97e63c9db3e5ea0/Assets/VRM/Runtime/FirstPerson/VRMFirstPerson.cs#L295-L299) of the UniVRM.
   *
   * The `cameraLayer` parameter specifies which layer will be assigned for `FirstPersonOnly` / `ThirdPersonOnly`.
   * In UniVRM, we specified those by naming each desired layer as `FIRSTPERSON_ONLY_LAYER` / `THIRDPERSON_ONLY_LAYER`
   * but we are going to specify these layers at here since we are unable to name layers in Three.js.
   *
   * @param cameraLayer Specify which layer will be for `FirstPersonOnly` / `ThirdPersonOnly`.
   */
  setup({
    firstPersonOnlyLayer = vrmClassVRMFirstPerson2.DEFAULT_FIRSTPERSON_ONLY_LAYER,
    thirdPersonOnlyLayer = vrmClassVRMFirstPerson2.DEFAULT_THIRDPERSON_ONLY_LAYER
  } = {}) {
    if (this._initializedLayers) {
      return;
    }
    this._firstPersonOnlyLayer = firstPersonOnlyLayer;
    this._thirdPersonOnlyLayer = thirdPersonOnlyLayer;
    this.meshAnnotations.forEach((item) => {
      item.meshes.forEach((mesh) => {
        if (item.type === "firstPersonOnly") {
          mesh.layers.set(this._firstPersonOnlyLayer);
          mesh.traverse((child) => child.layers.set(this._firstPersonOnlyLayer));
        } else if (item.type === "thirdPersonOnly") {
          mesh.layers.set(this._thirdPersonOnlyLayer);
          mesh.traverse((child) => child.layers.set(this._thirdPersonOnlyLayer));
        } else if (item.type === "auto") {
          this._createHeadlessModel(mesh);
        }
      });
    });
    this._initializedLayers = true;
  }
  _excludeTriangles(triangles, bws, skinIndex, exclude) {
    let count = 0;
    if (bws != null && bws.length > 0) {
      for (let i = 0; i < triangles.length; i += 3) {
        const a = triangles[i];
        const b = triangles[i + 1];
        const c = triangles[i + 2];
        const bw0 = bws[a];
        const skin0 = skinIndex[a];
        if (bw0[0] > 0 && exclude.includes(skin0[0])) continue;
        if (bw0[1] > 0 && exclude.includes(skin0[1])) continue;
        if (bw0[2] > 0 && exclude.includes(skin0[2])) continue;
        if (bw0[3] > 0 && exclude.includes(skin0[3])) continue;
        const bw1 = bws[b];
        const skin1 = skinIndex[b];
        if (bw1[0] > 0 && exclude.includes(skin1[0])) continue;
        if (bw1[1] > 0 && exclude.includes(skin1[1])) continue;
        if (bw1[2] > 0 && exclude.includes(skin1[2])) continue;
        if (bw1[3] > 0 && exclude.includes(skin1[3])) continue;
        const bw2 = bws[c];
        const skin2 = skinIndex[c];
        if (bw2[0] > 0 && exclude.includes(skin2[0])) continue;
        if (bw2[1] > 0 && exclude.includes(skin2[1])) continue;
        if (bw2[2] > 0 && exclude.includes(skin2[2])) continue;
        if (bw2[3] > 0 && exclude.includes(skin2[3])) continue;
        triangles[count++] = a;
        triangles[count++] = b;
        triangles[count++] = c;
      }
    }
    return count;
  }
  _createErasedMesh(src, erasingBonesIndex) {
    const dst = new THREE5.SkinnedMesh(src.geometry.clone(), src.material);
    dst.name = `${src.name}(erase)`;
    dst.frustumCulled = src.frustumCulled;
    dst.layers.set(this._firstPersonOnlyLayer);
    const geometry = dst.geometry;
    const skinIndexAttr = geometry.getAttribute("skinIndex");
    const skinIndexAttrArray = skinIndexAttr instanceof THREE5.GLBufferAttribute ? [] : skinIndexAttr.array;
    const skinIndex = [];
    for (let i = 0; i < skinIndexAttrArray.length; i += 4) {
      skinIndex.push([
        skinIndexAttrArray[i],
        skinIndexAttrArray[i + 1],
        skinIndexAttrArray[i + 2],
        skinIndexAttrArray[i + 3]
      ]);
    }
    const skinWeightAttr = geometry.getAttribute("skinWeight");
    const skinWeightAttrArray = skinWeightAttr instanceof THREE5.GLBufferAttribute ? [] : skinWeightAttr.array;
    const skinWeight = [];
    for (let i = 0; i < skinWeightAttrArray.length; i += 4) {
      skinWeight.push([
        skinWeightAttrArray[i],
        skinWeightAttrArray[i + 1],
        skinWeightAttrArray[i + 2],
        skinWeightAttrArray[i + 3]
      ]);
    }
    const index = geometry.getIndex();
    if (!index) {
      throw new Error("The geometry doesn't have an index buffer");
    }
    const oldTriangles = Array.from(index.array);
    const count = this._excludeTriangles(oldTriangles, skinWeight, skinIndex, erasingBonesIndex);
    const newTriangle = [];
    for (let i = 0; i < count; i++) {
      newTriangle[i] = oldTriangles[i];
    }
    geometry.setIndex(newTriangle);
    if (src.onBeforeRender) {
      dst.onBeforeRender = src.onBeforeRender;
    }
    dst.bind(new THREE5.Skeleton(src.skeleton.bones, src.skeleton.boneInverses), new THREE5.Matrix4());
    return dst;
  }
  _createHeadlessModelForSkinnedMesh(parent, mesh) {
    const eraseBoneIndexes = [];
    mesh.skeleton.bones.forEach((bone, index) => {
      if (this._isEraseTarget(bone)) eraseBoneIndexes.push(index);
    });
    if (!eraseBoneIndexes.length) {
      mesh.layers.enable(this._thirdPersonOnlyLayer);
      mesh.layers.enable(this._firstPersonOnlyLayer);
      return;
    }
    mesh.layers.set(this._thirdPersonOnlyLayer);
    const newMesh = this._createErasedMesh(mesh, eraseBoneIndexes);
    parent.add(newMesh);
  }
  _createHeadlessModel(node) {
    if (node.type === "Group") {
      node.layers.set(this._thirdPersonOnlyLayer);
      if (this._isEraseTarget(node)) {
        node.traverse((child) => child.layers.set(this._thirdPersonOnlyLayer));
      } else {
        const parent = new THREE5.Group();
        parent.name = `_headless_${node.name}`;
        parent.layers.set(this._firstPersonOnlyLayer);
        node.parent.add(parent);
        node.children.filter((child) => child.type === "SkinnedMesh").forEach((child) => {
          const skinnedMesh = child;
          this._createHeadlessModelForSkinnedMesh(parent, skinnedMesh);
        });
      }
    } else if (node.type === "SkinnedMesh") {
      const skinnedMesh = node;
      this._createHeadlessModelForSkinnedMesh(node.parent, skinnedMesh);
    } else {
      if (this._isEraseTarget(node)) {
        node.layers.set(this._thirdPersonOnlyLayer);
        node.traverse((child) => child.layers.set(this._thirdPersonOnlyLayer));
      }
    }
  }
  _isEraseTarget(bone) {
    if (bone === this.humanoid.getRawBoneNode("head")) {
      return true;
    } else if (!bone.parent) {
      return false;
    } else {
      return this._isEraseTarget(bone.parent);
    }
  }
};
Object.defineProperty(vrmBindingVRMFirstPerson, "name", { value: "_VRMFirstPerson2", configurable: true });
vrmBindingVRMFirstPerson.DEFAULT_FIRSTPERSON_ONLY_LAYER = 9;
vrmBindingVRMFirstPerson.DEFAULT_THIRDPERSON_ONLY_LAYER = 10;
var VRMFirstPerson = vrmBindingVRMFirstPerson;
var POSSIBLE_SPEC_VERSIONS2 = /* @__PURE__ */ new Set(["1.0", "1.0-beta"]);
var VRMFirstPersonLoaderPlugin = class {
  get name() {
    return "VRMFirstPersonLoaderPlugin";
  }
  constructor(parser) {
    this.parser = parser;
  }
  afterRoot(gltf) {
    return __async2(this, null, function* () {
      const vrmHumanoid = gltf.userData.vrmHumanoid;
      if (vrmHumanoid === null) {
        return;
      } else if (vrmHumanoid === void 0) {
        throw new Error(
          "VRMFirstPersonLoaderPlugin: vrmHumanoid is undefined. VRMHumanoidLoaderPlugin have to be used first"
        );
      }
      gltf.userData.vrmFirstPerson = yield this._import(gltf, vrmHumanoid);
    });
  }
  /**
   * Import a {@link VRMFirstPerson} from a VRM.
   *
   * @param gltf A parsed result of GLTF taken from GLTFLoader
   * @param humanoid A {@link VRMHumanoid} instance that represents the VRM
   */
  _import(gltf, humanoid) {
    return __async2(this, null, function* () {
      if (humanoid == null) {
        return null;
      }
      const v1Result = yield this._v1Import(gltf, humanoid);
      if (v1Result) {
        return v1Result;
      }
      const v0Result = yield this._v0Import(gltf, humanoid);
      if (v0Result) {
        return v0Result;
      }
      return null;
    });
  }
  _v1Import(gltf, humanoid) {
    return __async2(this, null, function* () {
      var _a, _b;
      const json = this.parser.json;
      const isVRMUsed = ((_a = json.extensionsUsed) == null ? void 0 : _a.indexOf("VRMC_vrm")) !== -1;
      if (!isVRMUsed) {
        return null;
      }
      const extension = (_b = json.extensions) == null ? void 0 : _b["VRMC_vrm"];
      if (!extension) {
        return null;
      }
      const specVersion = extension.specVersion;
      if (!POSSIBLE_SPEC_VERSIONS2.has(specVersion)) {
        console.warn(`VRMFirstPersonLoaderPlugin: Unknown VRMC_vrm specVersion "${specVersion}"`);
        return null;
      }
      const schemaFirstPerson = extension.firstPerson;
      const meshAnnotations = [];
      const nodePrimitivesMap = yield gltfExtractPrimitivesFromNodes(gltf);
      Array.from(nodePrimitivesMap.entries()).forEach(([nodeIndex, primitives]) => {
        var _a2, _b2;
        const annotation = (_a2 = schemaFirstPerson == null ? void 0 : schemaFirstPerson.meshAnnotations) == null ? void 0 : _a2.find((a) => a.node === nodeIndex);
        meshAnnotations.push({
          meshes: primitives,
          type: (_b2 = annotation == null ? void 0 : annotation.type) != null ? _b2 : "auto"
        });
      });
      return new VRMFirstPerson(humanoid, meshAnnotations);
    });
  }
  _v0Import(gltf, humanoid) {
    return __async2(this, null, function* () {
      var _a;
      const json = this.parser.json;
      const vrmExt = (_a = json.extensions) == null ? void 0 : _a.VRM;
      if (!vrmExt) {
        return null;
      }
      const schemaFirstPerson = vrmExt.firstPerson;
      if (!schemaFirstPerson) {
        return null;
      }
      const meshAnnotations = [];
      const nodePrimitivesMap = yield gltfExtractPrimitivesFromNodes(gltf);
      Array.from(nodePrimitivesMap.entries()).forEach(([nodeIndex, primitives]) => {
        const schemaNode = json.nodes[nodeIndex];
        const flag = schemaFirstPerson.meshAnnotations ? schemaFirstPerson.meshAnnotations.find((a) => a.mesh === schemaNode.mesh) : void 0;
        meshAnnotations.push({
          meshes: primitives,
          type: this._convertV0FlagToV1Type(flag == null ? void 0 : flag.firstPersonFlag)
        });
      });
      return new VRMFirstPerson(humanoid, meshAnnotations);
    });
  }
  _convertV0FlagToV1Type(flag) {
    if (flag === "FirstPersonOnly") {
      return "firstPersonOnly";
    } else if (flag === "ThirdPersonOnly") {
      return "thirdPersonOnly";
    } else if (flag === "Both") {
      return "both";
    } else {
      return "auto";
    }
  }
};
var VRMFirstPersonMeshAnnotationType = {
  Auto: "auto",
  Both: "both",
  ThirdPersonOnly: "thirdPersonOnly",
  FirstPersonOnly: "firstPersonOnly"
};
var _v3A = new THREE6.Vector3();
var _v3B = new THREE6.Vector3();
var _quatA = new THREE6.Quaternion();
var VRMHumanoidHelper = class extends THREE6.Group {
  constructor(humanoid) {
    super();
    this.vrmHumanoid = humanoid;
    this._boneAxesMap = /* @__PURE__ */ new Map();
    Object.values(humanoid.humanBones).forEach((bone) => {
      const helper = new THREE6.AxesHelper(1);
      helper.matrixAutoUpdate = false;
      helper.material.depthTest = false;
      helper.material.depthWrite = false;
      this.add(helper);
      this._boneAxesMap.set(bone, helper);
    });
  }
  dispose() {
    Array.from(this._boneAxesMap.values()).forEach((axes) => {
      axes.geometry.dispose();
      axes.material.dispose();
    });
  }
  updateMatrixWorld(force) {
    Array.from(this._boneAxesMap.entries()).forEach(([bone, axes]) => {
      bone.node.updateWorldMatrix(true, false);
      bone.node.matrixWorld.decompose(_v3A, _quatA, _v3B);
      const scale = _v3A.set(0.1, 0.1, 0.1).divide(_v3B);
      axes.matrix.copy(bone.node.matrixWorld).scale(scale);
    });
    super.updateMatrixWorld(force);
  }
};
var VRMHumanBoneList = [
  "hips",
  "spine",
  "chest",
  "upperChest",
  "neck",
  "head",
  "leftEye",
  "rightEye",
  "jaw",
  "leftUpperLeg",
  "leftLowerLeg",
  "leftFoot",
  "leftToes",
  "rightUpperLeg",
  "rightLowerLeg",
  "rightFoot",
  "rightToes",
  "leftShoulder",
  "leftUpperArm",
  "leftLowerArm",
  "leftHand",
  "rightShoulder",
  "rightUpperArm",
  "rightLowerArm",
  "rightHand",
  "leftThumbMetacarpal",
  "leftThumbProximal",
  "leftThumbDistal",
  "leftIndexProximal",
  "leftIndexIntermediate",
  "leftIndexDistal",
  "leftMiddleProximal",
  "leftMiddleIntermediate",
  "leftMiddleDistal",
  "leftRingProximal",
  "leftRingIntermediate",
  "leftRingDistal",
  "leftLittleProximal",
  "leftLittleIntermediate",
  "leftLittleDistal",
  "rightThumbMetacarpal",
  "rightThumbProximal",
  "rightThumbDistal",
  "rightIndexProximal",
  "rightIndexIntermediate",
  "rightIndexDistal",
  "rightMiddleProximal",
  "rightMiddleIntermediate",
  "rightMiddleDistal",
  "rightRingProximal",
  "rightRingIntermediate",
  "rightRingDistal",
  "rightLittleProximal",
  "rightLittleIntermediate",
  "rightLittleDistal"
];
var VRMHumanBoneName = {
  Hips: "hips",
  Spine: "spine",
  Chest: "chest",
  UpperChest: "upperChest",
  Neck: "neck",
  Head: "head",
  LeftEye: "leftEye",
  RightEye: "rightEye",
  Jaw: "jaw",
  LeftUpperLeg: "leftUpperLeg",
  LeftLowerLeg: "leftLowerLeg",
  LeftFoot: "leftFoot",
  LeftToes: "leftToes",
  RightUpperLeg: "rightUpperLeg",
  RightLowerLeg: "rightLowerLeg",
  RightFoot: "rightFoot",
  RightToes: "rightToes",
  LeftShoulder: "leftShoulder",
  LeftUpperArm: "leftUpperArm",
  LeftLowerArm: "leftLowerArm",
  LeftHand: "leftHand",
  RightShoulder: "rightShoulder",
  RightUpperArm: "rightUpperArm",
  RightLowerArm: "rightLowerArm",
  RightHand: "rightHand",
  LeftThumbMetacarpal: "leftThumbMetacarpal",
  LeftThumbProximal: "leftThumbProximal",
  LeftThumbDistal: "leftThumbDistal",
  LeftIndexProximal: "leftIndexProximal",
  LeftIndexIntermediate: "leftIndexIntermediate",
  LeftIndexDistal: "leftIndexDistal",
  LeftMiddleProximal: "leftMiddleProximal",
  LeftMiddleIntermediate: "leftMiddleIntermediate",
  LeftMiddleDistal: "leftMiddleDistal",
  LeftRingProximal: "leftRingProximal",
  LeftRingIntermediate: "leftRingIntermediate",
  LeftRingDistal: "leftRingDistal",
  LeftLittleProximal: "leftLittleProximal",
  LeftLittleIntermediate: "leftLittleIntermediate",
  LeftLittleDistal: "leftLittleDistal",
  RightThumbMetacarpal: "rightThumbMetacarpal",
  RightThumbProximal: "rightThumbProximal",
  RightThumbDistal: "rightThumbDistal",
  RightIndexProximal: "rightIndexProximal",
  RightIndexIntermediate: "rightIndexIntermediate",
  RightIndexDistal: "rightIndexDistal",
  RightMiddleProximal: "rightMiddleProximal",
  RightMiddleIntermediate: "rightMiddleIntermediate",
  RightMiddleDistal: "rightMiddleDistal",
  RightRingProximal: "rightRingProximal",
  RightRingIntermediate: "rightRingIntermediate",
  RightRingDistal: "rightRingDistal",
  RightLittleProximal: "rightLittleProximal",
  RightLittleIntermediate: "rightLittleIntermediate",
  RightLittleDistal: "rightLittleDistal"
};
var VRMHumanBoneParentMap = {
  hips: null,
  spine: "hips",
  chest: "spine",
  upperChest: "chest",
  neck: "upperChest",
  head: "neck",
  leftEye: "head",
  rightEye: "head",
  jaw: "head",
  leftUpperLeg: "hips",
  leftLowerLeg: "leftUpperLeg",
  leftFoot: "leftLowerLeg",
  leftToes: "leftFoot",
  rightUpperLeg: "hips",
  rightLowerLeg: "rightUpperLeg",
  rightFoot: "rightLowerLeg",
  rightToes: "rightFoot",
  leftShoulder: "upperChest",
  leftUpperArm: "leftShoulder",
  leftLowerArm: "leftUpperArm",
  leftHand: "leftLowerArm",
  rightShoulder: "upperChest",
  rightUpperArm: "rightShoulder",
  rightLowerArm: "rightUpperArm",
  rightHand: "rightLowerArm",
  leftThumbMetacarpal: "leftHand",
  leftThumbProximal: "leftThumbMetacarpal",
  leftThumbDistal: "leftThumbProximal",
  leftIndexProximal: "leftHand",
  leftIndexIntermediate: "leftIndexProximal",
  leftIndexDistal: "leftIndexIntermediate",
  leftMiddleProximal: "leftHand",
  leftMiddleIntermediate: "leftMiddleProximal",
  leftMiddleDistal: "leftMiddleIntermediate",
  leftRingProximal: "leftHand",
  leftRingIntermediate: "leftRingProximal",
  leftRingDistal: "leftRingIntermediate",
  leftLittleProximal: "leftHand",
  leftLittleIntermediate: "leftLittleProximal",
  leftLittleDistal: "leftLittleIntermediate",
  rightThumbMetacarpal: "rightHand",
  rightThumbProximal: "rightThumbMetacarpal",
  rightThumbDistal: "rightThumbProximal",
  rightIndexProximal: "rightHand",
  rightIndexIntermediate: "rightIndexProximal",
  rightIndexDistal: "rightIndexIntermediate",
  rightMiddleProximal: "rightHand",
  rightMiddleIntermediate: "rightMiddleProximal",
  rightMiddleDistal: "rightMiddleIntermediate",
  rightRingProximal: "rightHand",
  rightRingIntermediate: "rightRingProximal",
  rightRingDistal: "rightRingIntermediate",
  rightLittleProximal: "rightHand",
  rightLittleIntermediate: "rightLittleProximal",
  rightLittleDistal: "rightLittleIntermediate"
};
function quatInvertCompat(target) {
  if (target.invert) {
    target.invert();
  } else {
    target.inverse();
  }
  return target;
}
var _v3A2 = new THREE7.Vector3();
var _quatA2 = new THREE7.Quaternion();
var VRMRig = class {
  /**
   * Create a new {@link VRMHumanoid}.
   * @param humanBones A {@link VRMHumanBones} contains all the bones of the new humanoid
   */
  constructor(humanBones) {
    this.humanBones = humanBones;
    this.restPose = this.getAbsolutePose();
  }
  /**
   * Return the current absolute pose of this humanoid as a {@link VRMPose}.
   * Note that the output result will contain initial state of the VRM and not compatible between different models.
   * You might want to use {@link getPose} instead.
   */
  getAbsolutePose() {
    const pose = {};
    Object.keys(this.humanBones).forEach((vrmBoneNameString) => {
      const vrmBoneName = vrmBoneNameString;
      const node = this.getBoneNode(vrmBoneName);
      if (!node) {
        return;
      }
      _v3A2.copy(node.position);
      _quatA2.copy(node.quaternion);
      pose[vrmBoneName] = {
        position: _v3A2.toArray(),
        rotation: _quatA2.toArray()
      };
    });
    return pose;
  }
  /**
   * Return the current pose of this humanoid as a {@link VRMPose}.
   *
   * Each transform is a local transform relative from rest pose (T-pose).
   */
  getPose() {
    const pose = {};
    Object.keys(this.humanBones).forEach((boneNameString) => {
      const boneName = boneNameString;
      const node = this.getBoneNode(boneName);
      if (!node) {
        return;
      }
      _v3A2.set(0, 0, 0);
      _quatA2.identity();
      const restState = this.restPose[boneName];
      if (restState == null ? void 0 : restState.position) {
        _v3A2.fromArray(restState.position).negate();
      }
      if (restState == null ? void 0 : restState.rotation) {
        quatInvertCompat(_quatA2.fromArray(restState.rotation));
      }
      _v3A2.add(node.position);
      _quatA2.premultiply(node.quaternion);
      pose[boneName] = {
        position: _v3A2.toArray(),
        rotation: _quatA2.toArray()
      };
    });
    return pose;
  }
  /**
   * Let the humanoid do a specified pose.
   *
   * Each transform have to be a local transform relative from rest pose (T-pose).
   * You can pass what you got from {@link getPose}.
   *
   * @param poseObject A {@link VRMPose} that represents a single pose
   */
  setPose(poseObject) {
    Object.entries(poseObject).forEach(([boneNameString, state]) => {
      const boneName = boneNameString;
      const node = this.getBoneNode(boneName);
      if (!node) {
        return;
      }
      const restState = this.restPose[boneName];
      if (!restState) {
        return;
      }
      if (state == null ? void 0 : state.position) {
        node.position.fromArray(state.position);
        if (restState.position) {
          node.position.add(_v3A2.fromArray(restState.position));
        }
      }
      if (state == null ? void 0 : state.rotation) {
        node.quaternion.fromArray(state.rotation);
        if (restState.rotation) {
          node.quaternion.multiply(_quatA2.fromArray(restState.rotation));
        }
      }
    });
  }
  /**
   * Reset the humanoid to its rest pose.
   */
  resetPose() {
    Object.entries(this.restPose).forEach(([boneName, rest]) => {
      const node = this.getBoneNode(boneName);
      if (!node) {
        return;
      }
      if (rest == null ? void 0 : rest.position) {
        node.position.fromArray(rest.position);
      }
      if (rest == null ? void 0 : rest.rotation) {
        node.quaternion.fromArray(rest.rotation);
      }
    });
  }
  /**
   * Return a bone bound to a specified {@link VRMHumanBoneName}, as a {@link VRMHumanBone}.
   *
   * @param name Name of the bone you want
   */
  getBone(name) {
    var _a;
    return (_a = this.humanBones[name]) != null ? _a : void 0;
  }
  /**
   * Return a bone bound to a specified {@link VRMHumanBoneName}, as a `THREE.Object3D`.
   *
   * @param name Name of the bone you want
   */
  getBoneNode(name) {
    var _a, _b;
    return (_b = (_a = this.humanBones[name]) == null ? void 0 : _a.node) != null ? _b : null;
  }
};
var _v3A3 = new THREE8.Vector3();
var _quatA3 = new THREE8.Quaternion();
var _boneWorldPos = new THREE8.Vector3();
var VRMHumanoidRig = class vrmClassVRMHumanoidRig extends VRMRig {
  static _setupTransforms(modelRig) {
    const root = new THREE8.Object3D();
    root.name = "VRMHumanoidRig";
    const boneWorldPositions = {};
    const boneRotations = {};
    const parentWorldRotations = {};
    VRMHumanBoneList.forEach((boneName) => {
      var _a;
      const boneNode = modelRig.getBoneNode(boneName);
      if (boneNode) {
        const boneWorldPosition = new THREE8.Vector3();
        const boneWorldRotation = new THREE8.Quaternion();
        boneNode.updateWorldMatrix(true, false);
        boneNode.matrixWorld.decompose(boneWorldPosition, boneWorldRotation, _v3A3);
        boneWorldPositions[boneName] = boneWorldPosition;
        boneRotations[boneName] = boneNode.quaternion.clone();
        const parentWorldRotation = new THREE8.Quaternion();
        (_a = boneNode.parent) == null ? void 0 : _a.matrixWorld.decompose(_v3A3, parentWorldRotation, _v3A3);
        parentWorldRotations[boneName] = parentWorldRotation;
      }
    });
    const rigBones = {};
    VRMHumanBoneList.forEach((boneName) => {
      var _a;
      const boneNode = modelRig.getBoneNode(boneName);
      if (boneNode) {
        const boneWorldPosition = boneWorldPositions[boneName];
        let currentBoneName = boneName;
        let parentBoneWorldPosition;
        while (parentBoneWorldPosition == null) {
          currentBoneName = VRMHumanBoneParentMap[currentBoneName];
          if (currentBoneName == null) {
            break;
          }
          parentBoneWorldPosition = boneWorldPositions[currentBoneName];
        }
        const rigBoneNode = new THREE8.Object3D();
        rigBoneNode.name = "Normalized_" + boneNode.name;
        const parentRigBoneNode = currentBoneName ? (_a = rigBones[currentBoneName]) == null ? void 0 : _a.node : root;
        parentRigBoneNode.add(rigBoneNode);
        rigBoneNode.position.copy(boneWorldPosition);
        if (parentBoneWorldPosition) {
          rigBoneNode.position.sub(parentBoneWorldPosition);
        }
        rigBones[boneName] = { node: rigBoneNode };
      }
    });
    return {
      rigBones,
      root,
      parentWorldRotations,
      boneRotations
    };
  }
  constructor(humanoid) {
    const { rigBones, root, parentWorldRotations, boneRotations } = vrmClassVRMHumanoidRig._setupTransforms(humanoid);
    super(rigBones);
    this.original = humanoid;
    this.root = root;
    this._parentWorldRotations = parentWorldRotations;
    this._boneRotations = boneRotations;
  }
  /**
   * Update this humanoid rig.
   */
  update() {
    VRMHumanBoneList.forEach((boneName) => {
      const boneNode = this.original.getBoneNode(boneName);
      if (boneNode != null) {
        const rigBoneNode = this.getBoneNode(boneName);
        const parentWorldRotation = this._parentWorldRotations[boneName];
        const invParentWorldRotation = _quatA3.copy(parentWorldRotation).invert();
        const boneRotation = this._boneRotations[boneName];
        boneNode.quaternion.copy(rigBoneNode.quaternion).multiply(parentWorldRotation).premultiply(invParentWorldRotation).multiply(boneRotation);
        if (boneName === "hips") {
          const boneWorldPosition = rigBoneNode.getWorldPosition(_boneWorldPos);
          boneNode.parent.updateWorldMatrix(true, false);
          const parentWorldMatrix = boneNode.parent.matrixWorld;
          const localPosition = boneWorldPosition.applyMatrix4(parentWorldMatrix.invert());
          boneNode.position.copy(localPosition);
        }
      }
    });
  }
};
Object.defineProperty(VRMHumanoidRig, "name", { value: "_VRMHumanoidRig", configurable: true });
var VRMHumanoid = class vrmClassVRMHumanoid {
  // TODO: Rename
  /**
   * @deprecated Deprecated. Use either {@link rawRestPose} or {@link normalizedRestPose} instead.
   */
  get restPose() {
    console.warn("VRMHumanoid: restPose is deprecated. Use either rawRestPose or normalizedRestPose instead.");
    return this.rawRestPose;
  }
  /**
   * A {@link VRMPose} of its raw human bones that is its default state.
   * Note that it's not compatible with {@link setRawPose} and {@link getRawPose}, since it contains non-relative values of each local transforms.
   */
  get rawRestPose() {
    return this._rawHumanBones.restPose;
  }
  /**
   * A {@link VRMPose} of its normalized human bones that is its default state.
   * Note that it's not compatible with {@link setNormalizedPose} and {@link getNormalizedPose}, since it contains non-relative values of each local transforms.
   */
  get normalizedRestPose() {
    return this._normalizedHumanBones.restPose;
  }
  /**
   * A map from {@link VRMHumanBoneName} to raw {@link VRMHumanBone}s.
   */
  get humanBones() {
    return this._rawHumanBones.humanBones;
  }
  /**
   * A map from {@link VRMHumanBoneName} to raw {@link VRMHumanBone}s.
   */
  get rawHumanBones() {
    return this._rawHumanBones.humanBones;
  }
  /**
   * A map from {@link VRMHumanBoneName} to normalized {@link VRMHumanBone}s.
   */
  get normalizedHumanBones() {
    return this._normalizedHumanBones.humanBones;
  }
  /**
   * The root of normalized {@link VRMHumanBone}s.
   */
  get normalizedHumanBonesRoot() {
    return this._normalizedHumanBones.root;
  }
  /**
   * Create a new {@link VRMHumanoid}.
   * @param humanBones A {@link VRMHumanBones} contains all the bones of the new humanoid
   * @param autoUpdateHumanBones Whether it copies pose from normalizedHumanBones to rawHumanBones on {@link update}. `true` by default.
   */
  constructor(humanBones, options) {
    var _a;
    this.autoUpdateHumanBones = (_a = options == null ? void 0 : options.autoUpdateHumanBones) != null ? _a : true;
    this._rawHumanBones = new VRMRig(humanBones);
    this._normalizedHumanBones = new VRMHumanoidRig(this._rawHumanBones);
  }
  /**
   * Copy the given {@link VRMHumanoid} into this one.
   * @param source The {@link VRMHumanoid} you want to copy
   * @returns this
   */
  copy(source) {
    this.autoUpdateHumanBones = source.autoUpdateHumanBones;
    this._rawHumanBones = new VRMRig(source.humanBones);
    this._normalizedHumanBones = new VRMHumanoidRig(this._rawHumanBones);
    return this;
  }
  /**
   * Returns a clone of this {@link VRMHumanoid}.
   * @returns Copied {@link VRMHumanoid}
   */
  clone() {
    return new vrmClassVRMHumanoid(this.humanBones, { autoUpdateHumanBones: this.autoUpdateHumanBones }).copy(this);
  }
  /**
   * @deprecated Deprecated. Use either {@link getRawAbsolutePose} or {@link getNormalizedAbsolutePose} instead.
   */
  getAbsolutePose() {
    console.warn(
      "VRMHumanoid: getAbsolutePose() is deprecated. Use either getRawAbsolutePose() or getNormalizedAbsolutePose() instead."
    );
    return this.getRawAbsolutePose();
  }
  /**
   * Return the current absolute pose of this raw human bones as a {@link VRMPose}.
   * Note that the output result will contain initial state of the VRM and not compatible between different models.
   * You might want to use {@link getRawPose} instead.
   */
  getRawAbsolutePose() {
    return this._rawHumanBones.getAbsolutePose();
  }
  /**
   * Return the current absolute pose of this normalized human bones as a {@link VRMPose}.
   * Note that the output result will contain initial state of the VRM and not compatible between different models.
   * You might want to use {@link getNormalizedPose} instead.
   */
  getNormalizedAbsolutePose() {
    return this._normalizedHumanBones.getAbsolutePose();
  }
  /**
   * @deprecated Deprecated. Use either {@link getRawPose} or {@link getNormalizedPose} instead.
   */
  getPose() {
    console.warn("VRMHumanoid: getPose() is deprecated. Use either getRawPose() or getNormalizedPose() instead.");
    return this.getRawPose();
  }
  /**
   * Return the current pose of raw human bones as a {@link VRMPose}.
   *
   * Each transform is a local transform relative from rest pose (T-pose).
   */
  getRawPose() {
    return this._rawHumanBones.getPose();
  }
  /**
   * Return the current pose of normalized human bones as a {@link VRMPose}.
   *
   * Each transform is a local transform relative from rest pose (T-pose).
   */
  getNormalizedPose() {
    return this._normalizedHumanBones.getPose();
  }
  /**
   * @deprecated Deprecated. Use either {@link setRawPose} or {@link setNormalizedPose} instead.
   */
  setPose(poseObject) {
    console.warn("VRMHumanoid: setPose() is deprecated. Use either setRawPose() or setNormalizedPose() instead.");
    return this.setRawPose(poseObject);
  }
  /**
   * Let the raw human bones do a specified pose.
   *
   * Each transform have to be a local transform relative from rest pose (T-pose).
   * You can pass what you got from {@link getRawPose}.
   *
   * If you are using {@link autoUpdateHumanBones}, you might want to use {@link setNormalizedPose} instead.
   *
   * @param poseObject A {@link VRMPose} that represents a single pose
   */
  setRawPose(poseObject) {
    return this._rawHumanBones.setPose(poseObject);
  }
  /**
   * Let the normalized human bones do a specified pose.
   *
   * Each transform have to be a local transform relative from rest pose (T-pose).
   * You can pass what you got from {@link getNormalizedPose}.
   *
   * @param poseObject A {@link VRMPose} that represents a single pose
   */
  setNormalizedPose(poseObject) {
    return this._normalizedHumanBones.setPose(poseObject);
  }
  /**
   * @deprecated Deprecated. Use either {@link resetRawPose} or {@link resetNormalizedPose} instead.
   */
  resetPose() {
    console.warn("VRMHumanoid: resetPose() is deprecated. Use either resetRawPose() or resetNormalizedPose() instead.");
    return this.resetRawPose();
  }
  /**
   * Reset the raw humanoid to its rest pose.
   *
   * If you are using {@link autoUpdateHumanBones}, you might want to use {@link resetNormalizedPose} instead.
   */
  resetRawPose() {
    return this._rawHumanBones.resetPose();
  }
  /**
   * Reset the normalized humanoid to its rest pose.
   */
  resetNormalizedPose() {
    return this._normalizedHumanBones.resetPose();
  }
  /**
   * @deprecated Deprecated. Use either {@link getRawBone} or {@link getNormalizedBone} instead.
   */
  getBone(name) {
    console.warn("VRMHumanoid: getBone() is deprecated. Use either getRawBone() or getNormalizedBone() instead.");
    return this.getRawBone(name);
  }
  /**
   * Return a raw {@link VRMHumanBone} bound to a specified {@link VRMHumanBoneName}.
   *
   * @param name Name of the bone you want
   */
  getRawBone(name) {
    return this._rawHumanBones.getBone(name);
  }
  /**
   * Return a normalized {@link VRMHumanBone} bound to a specified {@link VRMHumanBoneName}.
   *
   * @param name Name of the bone you want
   */
  getNormalizedBone(name) {
    return this._normalizedHumanBones.getBone(name);
  }
  /**
   * @deprecated Deprecated. Use either {@link getRawBoneNode} or {@link getNormalizedBoneNode} instead.
   */
  getBoneNode(name) {
    console.warn(
      "VRMHumanoid: getBoneNode() is deprecated. Use either getRawBoneNode() or getNormalizedBoneNode() instead."
    );
    return this.getRawBoneNode(name);
  }
  /**
   * Return a raw bone as a `THREE.Object3D` bound to a specified {@link VRMHumanBoneName}.
   *
   * @param name Name of the bone you want
   */
  getRawBoneNode(name) {
    return this._rawHumanBones.getBoneNode(name);
  }
  /**
   * Return a normalized bone as a `THREE.Object3D` bound to a specified {@link VRMHumanBoneName}.
   *
   * @param name Name of the bone you want
   */
  getNormalizedBoneNode(name) {
    return this._normalizedHumanBones.getBoneNode(name);
  }
  /**
   * Update the humanoid component.
   *
   * If {@link autoUpdateHumanBones} is `true`, it transfers the pose of normalized human bones to raw human bones.
   */
  update() {
    if (this.autoUpdateHumanBones) {
      this._normalizedHumanBones.update();
    }
  }
};
Object.defineProperty(VRMHumanoid, "name", { value: "_VRMHumanoid", configurable: true });
var VRMRequiredHumanBoneName = {
  Hips: "hips",
  Spine: "spine",
  Head: "head",
  LeftUpperLeg: "leftUpperLeg",
  LeftLowerLeg: "leftLowerLeg",
  LeftFoot: "leftFoot",
  RightUpperLeg: "rightUpperLeg",
  RightLowerLeg: "rightLowerLeg",
  RightFoot: "rightFoot",
  LeftUpperArm: "leftUpperArm",
  LeftLowerArm: "leftLowerArm",
  LeftHand: "leftHand",
  RightUpperArm: "rightUpperArm",
  RightLowerArm: "rightLowerArm",
  RightHand: "rightHand"
};
var POSSIBLE_SPEC_VERSIONS3 = /* @__PURE__ */ new Set(["1.0", "1.0-beta"]);
var thumbBoneNameMap = {
  leftThumbProximal: "leftThumbMetacarpal",
  leftThumbIntermediate: "leftThumbProximal",
  rightThumbProximal: "rightThumbMetacarpal",
  rightThumbIntermediate: "rightThumbProximal"
};
var VRMHumanoidLoaderPlugin = class {
  get name() {
    return "VRMHumanoidLoaderPlugin";
  }
  constructor(parser, options) {
    this.parser = parser;
    this.helperRoot = options == null ? void 0 : options.helperRoot;
    this.autoUpdateHumanBones = options == null ? void 0 : options.autoUpdateHumanBones;
  }
  afterRoot(gltf) {
    return __async2(this, null, function* () {
      gltf.userData.vrmHumanoid = yield this._import(gltf);
    });
  }
  /**
   * Import a {@link VRMHumanoid} from a VRM.
   *
   * @param gltf A parsed result of GLTF taken from GLTFLoader
   */
  _import(gltf) {
    return __async2(this, null, function* () {
      const v1Result = yield this._v1Import(gltf);
      if (v1Result) {
        return v1Result;
      }
      const v0Result = yield this._v0Import(gltf);
      if (v0Result) {
        return v0Result;
      }
      return null;
    });
  }
  _v1Import(gltf) {
    return __async2(this, null, function* () {
      var _a, _b;
      const json = this.parser.json;
      const isVRMUsed = ((_a = json.extensionsUsed) == null ? void 0 : _a.indexOf("VRMC_vrm")) !== -1;
      if (!isVRMUsed) {
        return null;
      }
      const extension = (_b = json.extensions) == null ? void 0 : _b["VRMC_vrm"];
      if (!extension) {
        return null;
      }
      const specVersion = extension.specVersion;
      if (!POSSIBLE_SPEC_VERSIONS3.has(specVersion)) {
        console.warn(`VRMHumanoidLoaderPlugin: Unknown VRMC_vrm specVersion "${specVersion}"`);
        return null;
      }
      const schemaHumanoid = extension.humanoid;
      if (!schemaHumanoid) {
        return null;
      }
      const existsPreviousThumbName = schemaHumanoid.humanBones.leftThumbIntermediate != null || schemaHumanoid.humanBones.rightThumbIntermediate != null;
      const humanBones = {};
      if (schemaHumanoid.humanBones != null) {
        yield Promise.all(
          Object.entries(schemaHumanoid.humanBones).map((_0) => __async2(this, [_0], function* ([boneNameString, schemaHumanBone]) {
            let boneName = boneNameString;
            const index = schemaHumanBone.node;
            if (existsPreviousThumbName) {
              const thumbBoneName = thumbBoneNameMap[boneName];
              if (thumbBoneName != null) {
                boneName = thumbBoneName;
              }
            }
            const node = yield this.parser.getDependency("node", index);
            if (node == null) {
              console.warn(`A glTF node bound to the humanoid bone ${boneName} (index = ${index}) does not exist`);
              return;
            }
            humanBones[boneName] = { node };
          }))
        );
      }
      const humanoid = new VRMHumanoid(this._ensureRequiredBonesExist(humanBones), {
        autoUpdateHumanBones: this.autoUpdateHumanBones
      });
      gltf.scene.add(humanoid.normalizedHumanBonesRoot);
      if (this.helperRoot) {
        const helper = new VRMHumanoidHelper(humanoid);
        this.helperRoot.add(helper);
        helper.renderOrder = this.helperRoot.renderOrder;
      }
      return humanoid;
    });
  }
  _v0Import(gltf) {
    return __async2(this, null, function* () {
      var _a;
      const json = this.parser.json;
      const vrmExt = (_a = json.extensions) == null ? void 0 : _a.VRM;
      if (!vrmExt) {
        return null;
      }
      const schemaHumanoid = vrmExt.humanoid;
      if (!schemaHumanoid) {
        return null;
      }
      const humanBones = {};
      if (schemaHumanoid.humanBones != null) {
        yield Promise.all(
          schemaHumanoid.humanBones.map((bone) => __async2(this, null, function* () {
            const boneName = bone.bone;
            const index = bone.node;
            if (boneName == null || index == null) {
              return;
            }
            if (index < 0) {
              console.warn(
                `A glTF node index for the humanoid bone ${boneName} is negative (${index}), ignoring this bone.`
              );
              return;
            }
            const node = yield this.parser.getDependency("node", index);
            if (node == null) {
              console.warn(`A glTF node bound to the humanoid bone ${boneName} (index = ${index}) does not exist`);
              return;
            }
            const thumbBoneName = thumbBoneNameMap[boneName];
            const newBoneName = thumbBoneName != null ? thumbBoneName : boneName;
            if (humanBones[newBoneName] != null) {
              console.warn(
                `Multiple bone entries for ${newBoneName} detected (index = ${index}), ignoring duplicated entries.`
              );
              return;
            }
            humanBones[newBoneName] = { node };
          }))
        );
      }
      const humanoid = new VRMHumanoid(this._ensureRequiredBonesExist(humanBones), {
        autoUpdateHumanBones: this.autoUpdateHumanBones
      });
      gltf.scene.add(humanoid.normalizedHumanBonesRoot);
      if (this.helperRoot) {
        const helper = new VRMHumanoidHelper(humanoid);
        this.helperRoot.add(helper);
        helper.renderOrder = this.helperRoot.renderOrder;
      }
      return humanoid;
    });
  }
  /**
   * Ensure required bones exist in given human bones.
   * @param humanBones Human bones
   * @returns Human bones, no longer partial!
   */
  _ensureRequiredBonesExist(humanBones) {
    const missingRequiredBones = Object.values(VRMRequiredHumanBoneName).filter(
      (requiredBoneName) => humanBones[requiredBoneName] == null
    );
    if (missingRequiredBones.length > 0) {
      throw new Error(
        `VRMHumanoidLoaderPlugin: These humanoid bones are required but not exist: ${missingRequiredBones.join(", ")}`
      );
    }
    return humanBones;
  }
};
var FanBufferGeometry = class extends THREE9.BufferGeometry {
  constructor() {
    super();
    this._currentTheta = 0;
    this._currentRadius = 0;
    this.theta = 0;
    this.radius = 0;
    this._currentTheta = 0;
    this._currentRadius = 0;
    this._attrPos = new THREE9.BufferAttribute(new Float32Array(65 * 3), 3);
    this.setAttribute("position", this._attrPos);
    this._attrIndex = new THREE9.BufferAttribute(new Uint16Array(3 * 63), 1);
    this.setIndex(this._attrIndex);
    this._buildIndex();
    this.update();
  }
  update() {
    let shouldUpdateGeometry = false;
    if (this._currentTheta !== this.theta) {
      this._currentTheta = this.theta;
      shouldUpdateGeometry = true;
    }
    if (this._currentRadius !== this.radius) {
      this._currentRadius = this.radius;
      shouldUpdateGeometry = true;
    }
    if (shouldUpdateGeometry) {
      this._buildPosition();
    }
  }
  _buildPosition() {
    this._attrPos.setXYZ(0, 0, 0, 0);
    for (let i = 0; i < 64; i++) {
      const t = i / 63 * this._currentTheta;
      this._attrPos.setXYZ(i + 1, this._currentRadius * Math.sin(t), 0, this._currentRadius * Math.cos(t));
    }
    this._attrPos.needsUpdate = true;
  }
  _buildIndex() {
    for (let i = 0; i < 63; i++) {
      this._attrIndex.setXYZ(i * 3, 0, i + 1, i + 2);
    }
    this._attrIndex.needsUpdate = true;
  }
};
var LineAndSphereBufferGeometry = class extends THREE10.BufferGeometry {
  constructor() {
    super();
    this.radius = 0;
    this._currentRadius = 0;
    this.tail = new THREE10.Vector3();
    this._currentTail = new THREE10.Vector3();
    this._attrPos = new THREE10.BufferAttribute(new Float32Array(294), 3);
    this.setAttribute("position", this._attrPos);
    this._attrIndex = new THREE10.BufferAttribute(new Uint16Array(194), 1);
    this.setIndex(this._attrIndex);
    this._buildIndex();
    this.update();
  }
  update() {
    let shouldUpdateGeometry = false;
    if (this._currentRadius !== this.radius) {
      this._currentRadius = this.radius;
      shouldUpdateGeometry = true;
    }
    if (!this._currentTail.equals(this.tail)) {
      this._currentTail.copy(this.tail);
      shouldUpdateGeometry = true;
    }
    if (shouldUpdateGeometry) {
      this._buildPosition();
    }
  }
  _buildPosition() {
    for (let i = 0; i < 32; i++) {
      const t = i / 16 * Math.PI;
      this._attrPos.setXYZ(i, Math.cos(t), Math.sin(t), 0);
      this._attrPos.setXYZ(32 + i, 0, Math.cos(t), Math.sin(t));
      this._attrPos.setXYZ(64 + i, Math.sin(t), 0, Math.cos(t));
    }
    this.scale(this._currentRadius, this._currentRadius, this._currentRadius);
    this.translate(this._currentTail.x, this._currentTail.y, this._currentTail.z);
    this._attrPos.setXYZ(96, 0, 0, 0);
    this._attrPos.setXYZ(97, this._currentTail.x, this._currentTail.y, this._currentTail.z);
    this._attrPos.needsUpdate = true;
  }
  _buildIndex() {
    for (let i = 0; i < 32; i++) {
      const i1 = (i + 1) % 32;
      this._attrIndex.setXY(i * 2, i, i1);
      this._attrIndex.setXY(64 + i * 2, 32 + i, 32 + i1);
      this._attrIndex.setXY(128 + i * 2, 64 + i, 64 + i1);
    }
    this._attrIndex.setXY(192, 96, 97);
    this._attrIndex.needsUpdate = true;
  }
};
var _quatA4 = new THREE11.Quaternion();
var _quatB = new THREE11.Quaternion();
var _v3A4 = new THREE11.Vector3();
var _v3B2 = new THREE11.Vector3();
var SQRT_2_OVER_2 = Math.sqrt(2) / 2;
var QUAT_XY_CW90 = new THREE11.Quaternion(0, 0, -SQRT_2_OVER_2, SQRT_2_OVER_2);
var VEC3_POSITIVE_Y = new THREE11.Vector3(0, 1, 0);
var VRMLookAtHelper = class extends THREE11.Group {
  constructor(lookAt) {
    super();
    this.matrixAutoUpdate = false;
    this.vrmLookAt = lookAt;
    {
      const geometry = new FanBufferGeometry();
      geometry.radius = 0.5;
      const material = new THREE11.MeshBasicMaterial({
        color: 65280,
        transparent: true,
        opacity: 0.5,
        side: THREE11.DoubleSide,
        depthTest: false,
        depthWrite: false
      });
      this._meshPitch = new THREE11.Mesh(geometry, material);
      this.add(this._meshPitch);
    }
    {
      const geometry = new FanBufferGeometry();
      geometry.radius = 0.5;
      const material = new THREE11.MeshBasicMaterial({
        color: 16711680,
        transparent: true,
        opacity: 0.5,
        side: THREE11.DoubleSide,
        depthTest: false,
        depthWrite: false
      });
      this._meshYaw = new THREE11.Mesh(geometry, material);
      this.add(this._meshYaw);
    }
    {
      const geometry = new LineAndSphereBufferGeometry();
      geometry.radius = 0.1;
      const material = new THREE11.LineBasicMaterial({
        color: 16777215,
        depthTest: false,
        depthWrite: false
      });
      this._lineTarget = new THREE11.LineSegments(geometry, material);
      this._lineTarget.frustumCulled = false;
      this.add(this._lineTarget);
    }
  }
  dispose() {
    this._meshYaw.geometry.dispose();
    this._meshYaw.material.dispose();
    this._meshPitch.geometry.dispose();
    this._meshPitch.material.dispose();
    this._lineTarget.geometry.dispose();
    this._lineTarget.material.dispose();
  }
  updateMatrixWorld(force) {
    const yaw = THREE11.MathUtils.DEG2RAD * this.vrmLookAt.yaw;
    this._meshYaw.geometry.theta = yaw;
    this._meshYaw.geometry.update();
    const pitch = THREE11.MathUtils.DEG2RAD * this.vrmLookAt.pitch;
    this._meshPitch.geometry.theta = pitch;
    this._meshPitch.geometry.update();
    this.vrmLookAt.getLookAtWorldPosition(_v3A4);
    this.vrmLookAt.getLookAtWorldQuaternion(_quatA4);
    _quatA4.multiply(this.vrmLookAt.getFaceFrontQuaternion(_quatB));
    this._meshYaw.position.copy(_v3A4);
    this._meshYaw.quaternion.copy(_quatA4);
    this._meshPitch.position.copy(_v3A4);
    this._meshPitch.quaternion.copy(_quatA4);
    this._meshPitch.quaternion.multiply(_quatB.setFromAxisAngle(VEC3_POSITIVE_Y, yaw));
    this._meshPitch.quaternion.multiply(QUAT_XY_CW90);
    const { target, autoUpdate } = this.vrmLookAt;
    if (target != null && autoUpdate) {
      target.getWorldPosition(_v3B2).sub(_v3A4);
      this._lineTarget.geometry.tail.copy(_v3B2);
      this._lineTarget.geometry.update();
      this._lineTarget.position.copy(_v3A4);
    }
    super.updateMatrixWorld(force);
  }
};
var _position = new THREE12.Vector3();
var _scale = new THREE12.Vector3();
function getWorldQuaternionLite(object, out) {
  object.matrixWorld.decompose(_position, out, _scale);
  return out;
}
function calcAzimuthAltitude(vector) {
  return [Math.atan2(-vector.z, vector.x), Math.atan2(vector.y, Math.sqrt(vector.x * vector.x + vector.z * vector.z))];
}
function sanitizeAngle(angle) {
  const roundTurn = Math.round(angle / 2 / Math.PI);
  return angle - 2 * Math.PI * roundTurn;
}
var VEC3_POSITIVE_Z = new THREE13.Vector3(0, 0, 1);
var _v3A5 = new THREE13.Vector3();
var _v3B3 = new THREE13.Vector3();
var _v3C = new THREE13.Vector3();
var _quatA5 = new THREE13.Quaternion();
var _quatB2 = new THREE13.Quaternion();
var _quatC = new THREE13.Quaternion();
var _quatD = new THREE13.Quaternion();
var _eulerA = new THREE13.Euler();
var _VRMLookAt = class _VRMLookAt2 {
  /**
   * Create a new {@link VRMLookAt}.
   *
   * @param humanoid A {@link VRMHumanoid}
   * @param applier A {@link VRMLookAtApplier}
   */
  constructor(humanoid, applier) {
    this.offsetFromHeadBone = new THREE13.Vector3();
    this.autoUpdate = true;
    this.faceFront = new THREE13.Vector3(0, 0, 1);
    this.humanoid = humanoid;
    this.applier = applier;
    this._yaw = 0;
    this._pitch = 0;
    this._needsUpdate = true;
    this._restHeadWorldQuaternion = this.getLookAtWorldQuaternion(new THREE13.Quaternion());
  }
  /**
   * Its current angle around Y axis, in degree.
   */
  get yaw() {
    return this._yaw;
  }
  /**
   * Its current angle around Y axis, in degree.
   */
  set yaw(value) {
    this._yaw = value;
    this._needsUpdate = true;
  }
  /**
   * Its current angle around X axis, in degree.
   */
  get pitch() {
    return this._pitch;
  }
  /**
   * Its current angle around X axis, in degree.
   */
  set pitch(value) {
    this._pitch = value;
    this._needsUpdate = true;
  }
  /**
   * @deprecated Use {@link getEuler} instead.
   */
  get euler() {
    console.warn("VRMLookAt: euler is deprecated. use getEuler() instead.");
    return this.getEuler(new THREE13.Euler());
  }
  /**
   * Get its yaw-pitch angles as an `Euler`.
   * Does NOT consider {@link faceFront}; it returns `Euler(0, 0, 0; "YXZ")` by default regardless of the faceFront value.
   *
   * @param target The target euler
   */
  getEuler(target) {
    return target.set(THREE13.MathUtils.DEG2RAD * this._pitch, THREE13.MathUtils.DEG2RAD * this._yaw, 0, "YXZ");
  }
  /**
   * Copy the given {@link VRMLookAt} into this one.
   * {@link humanoid} must be same as the source one.
   * {@link applier} will reference the same instance as the source one.
   * @param source The {@link VRMLookAt} you want to copy
   * @returns this
   */
  copy(source) {
    if (this.humanoid !== source.humanoid) {
      throw new Error("VRMLookAt: humanoid must be same in order to copy");
    }
    this.offsetFromHeadBone.copy(source.offsetFromHeadBone);
    this.applier = source.applier;
    this.autoUpdate = source.autoUpdate;
    this.target = source.target;
    this.faceFront.copy(source.faceFront);
    return this;
  }
  /**
   * Returns a clone of this {@link VRMLookAt}.
   * Note that {@link humanoid} and {@link applier} will reference the same instance as this one.
   * @returns Copied {@link VRMLookAt}
   */
  clone() {
    return new _VRMLookAt2(this.humanoid, this.applier).copy(this);
  }
  /**
   * Reset the lookAt direction (yaw and pitch) to the initial direction.
   */
  reset() {
    this._yaw = 0;
    this._pitch = 0;
    this._needsUpdate = true;
  }
  /**
   * Get its lookAt position in world coordinate.
   *
   * @param target A target `THREE.Vector3`
   */
  getLookAtWorldPosition(target) {
    const head = this.humanoid.getRawBoneNode("head");
    return target.copy(this.offsetFromHeadBone).applyMatrix4(head.matrixWorld);
  }
  /**
   * Get its lookAt rotation in world coordinate.
   * Does NOT consider {@link faceFront}.
   *
   * @param target A target `THREE.Quaternion`
   */
  getLookAtWorldQuaternion(target) {
    const head = this.humanoid.getRawBoneNode("head");
    return getWorldQuaternionLite(head, target);
  }
  /**
   * Get a quaternion that rotates the +Z unit vector of the humanoid Head to the {@link faceFront} direction.
   *
   * @param target A target `THREE.Quaternion`
   */
  getFaceFrontQuaternion(target) {
    if (this.faceFront.distanceToSquared(VEC3_POSITIVE_Z) < 0.01) {
      return target.copy(this._restHeadWorldQuaternion).invert();
    }
    const [faceFrontAzimuth, faceFrontAltitude] = calcAzimuthAltitude(this.faceFront);
    _eulerA.set(0, 0.5 * Math.PI + faceFrontAzimuth, faceFrontAltitude, "YZX");
    return target.setFromEuler(_eulerA).premultiply(_quatD.copy(this._restHeadWorldQuaternion).invert());
  }
  /**
   * Get its LookAt direction in world coordinate.
   *
   * @param target A target `THREE.Vector3`
   */
  getLookAtWorldDirection(target) {
    this.getLookAtWorldQuaternion(_quatB2);
    this.getFaceFrontQuaternion(_quatC);
    return target.copy(VEC3_POSITIVE_Z).applyQuaternion(_quatB2).applyQuaternion(_quatC).applyEuler(this.getEuler(_eulerA));
  }
  /**
   * Set its lookAt target position.
   *
   * Note that its result will be instantly overwritten if {@link VRMLookAtHead.autoUpdate} is enabled.
   *
   * If you want to track an object continuously, you might want to use {@link target} instead.
   *
   * @param position A target position, in world space
   */
  lookAt(position) {
    const headRotDiffInv = _quatA5.copy(this._restHeadWorldQuaternion).multiply(quatInvertCompat(this.getLookAtWorldQuaternion(_quatB2)));
    const headPos = this.getLookAtWorldPosition(_v3B3);
    const lookAtDir = _v3C.copy(position).sub(headPos).applyQuaternion(headRotDiffInv).normalize();
    const [azimuthFrom, altitudeFrom] = calcAzimuthAltitude(this.faceFront);
    const [azimuthTo, altitudeTo] = calcAzimuthAltitude(lookAtDir);
    const yaw = sanitizeAngle(azimuthTo - azimuthFrom);
    const pitch = sanitizeAngle(altitudeFrom - altitudeTo);
    this._yaw = THREE13.MathUtils.RAD2DEG * yaw;
    this._pitch = THREE13.MathUtils.RAD2DEG * pitch;
    this._needsUpdate = true;
  }
  /**
   * Update the VRMLookAtHead.
   * If {@link autoUpdate} is enabled, this will make it look at the {@link target}.
   *
   * @param delta deltaTime, it isn't used though. You can use the parameter if you want to use this in your own extended {@link VRMLookAt}.
   */
  update(delta) {
    if (this.target != null && this.autoUpdate) {
      this.lookAt(this.target.getWorldPosition(_v3A5));
    }
    if (this._needsUpdate) {
      this._needsUpdate = false;
      this.applier.applyYawPitch(this._yaw, this._pitch);
    }
  }
};
_VRMLookAt.EULER_ORDER = "YXZ";
var VRMLookAt = _VRMLookAt;
var VEC3_POSITIVE_Z2 = new THREE14.Vector3(0, 0, 1);
var _quatA6 = new THREE14.Quaternion();
var _quatB3 = new THREE14.Quaternion();
var _eulerA2 = new THREE14.Euler(0, 0, 0, "YXZ");
var VRMLookAtBoneApplier = class {
  /**
   * Create a new {@link VRMLookAtBoneApplier}.
   *
   * @param humanoid A {@link VRMHumanoid}
   * @param rangeMapHorizontalInner A {@link VRMLookAtRangeMap} used for inner transverse direction
   * @param rangeMapHorizontalOuter A {@link VRMLookAtRangeMap} used for outer transverse direction
   * @param rangeMapVerticalDown A {@link VRMLookAtRangeMap} used for down direction
   * @param rangeMapVerticalUp A {@link VRMLookAtRangeMap} used for up direction
   */
  constructor(humanoid, rangeMapHorizontalInner, rangeMapHorizontalOuter, rangeMapVerticalDown, rangeMapVerticalUp) {
    this.humanoid = humanoid;
    this.rangeMapHorizontalInner = rangeMapHorizontalInner;
    this.rangeMapHorizontalOuter = rangeMapHorizontalOuter;
    this.rangeMapVerticalDown = rangeMapVerticalDown;
    this.rangeMapVerticalUp = rangeMapVerticalUp;
    this.faceFront = new THREE14.Vector3(0, 0, 1);
    this._restQuatLeftEye = new THREE14.Quaternion();
    this._restQuatRightEye = new THREE14.Quaternion();
    this._restLeftEyeParentWorldQuat = new THREE14.Quaternion();
    this._restRightEyeParentWorldQuat = new THREE14.Quaternion();
    const leftEye = this.humanoid.getRawBoneNode("leftEye");
    const rightEye = this.humanoid.getRawBoneNode("rightEye");
    if (leftEye) {
      this._restQuatLeftEye.copy(leftEye.quaternion);
      getWorldQuaternionLite(leftEye.parent, this._restLeftEyeParentWorldQuat);
    }
    if (rightEye) {
      this._restQuatRightEye.copy(rightEye.quaternion);
      getWorldQuaternionLite(rightEye.parent, this._restRightEyeParentWorldQuat);
    }
  }
  /**
   * Apply the input angle to its associated VRM model.
   *
   * @param yaw Rotation around Y axis, in degree
   * @param pitch Rotation around X axis, in degree
   */
  applyYawPitch(yaw, pitch) {
    const leftEye = this.humanoid.getRawBoneNode("leftEye");
    const rightEye = this.humanoid.getRawBoneNode("rightEye");
    const leftEyeNormalized = this.humanoid.getNormalizedBoneNode("leftEye");
    const rightEyeNormalized = this.humanoid.getNormalizedBoneNode("rightEye");
    if (leftEye) {
      if (pitch < 0) {
        _eulerA2.x = -THREE14.MathUtils.DEG2RAD * this.rangeMapVerticalDown.map(-pitch);
      } else {
        _eulerA2.x = THREE14.MathUtils.DEG2RAD * this.rangeMapVerticalUp.map(pitch);
      }
      if (yaw < 0) {
        _eulerA2.y = -THREE14.MathUtils.DEG2RAD * this.rangeMapHorizontalInner.map(-yaw);
      } else {
        _eulerA2.y = THREE14.MathUtils.DEG2RAD * this.rangeMapHorizontalOuter.map(yaw);
      }
      _quatA6.setFromEuler(_eulerA2);
      this._getWorldFaceFrontQuat(_quatB3);
      leftEyeNormalized.quaternion.copy(_quatB3).multiply(_quatA6).multiply(_quatB3.invert());
      _quatA6.copy(this._restLeftEyeParentWorldQuat);
      leftEye.quaternion.copy(leftEyeNormalized.quaternion).multiply(_quatA6).premultiply(_quatA6.invert()).multiply(this._restQuatLeftEye);
    }
    if (rightEye) {
      if (pitch < 0) {
        _eulerA2.x = -THREE14.MathUtils.DEG2RAD * this.rangeMapVerticalDown.map(-pitch);
      } else {
        _eulerA2.x = THREE14.MathUtils.DEG2RAD * this.rangeMapVerticalUp.map(pitch);
      }
      if (yaw < 0) {
        _eulerA2.y = -THREE14.MathUtils.DEG2RAD * this.rangeMapHorizontalOuter.map(-yaw);
      } else {
        _eulerA2.y = THREE14.MathUtils.DEG2RAD * this.rangeMapHorizontalInner.map(yaw);
      }
      _quatA6.setFromEuler(_eulerA2);
      this._getWorldFaceFrontQuat(_quatB3);
      rightEyeNormalized.quaternion.copy(_quatB3).multiply(_quatA6).multiply(_quatB3.invert());
      _quatA6.copy(this._restRightEyeParentWorldQuat);
      rightEye.quaternion.copy(rightEyeNormalized.quaternion).multiply(_quatA6).premultiply(_quatA6.invert()).multiply(this._restQuatRightEye);
    }
  }
  /**
   * @deprecated Use {@link applyYawPitch} instead.
   */
  lookAt(euler) {
    console.warn("VRMLookAtBoneApplier: lookAt() is deprecated. use apply() instead.");
    const yaw = THREE14.MathUtils.RAD2DEG * euler.y;
    const pitch = THREE14.MathUtils.RAD2DEG * euler.x;
    this.applyYawPitch(yaw, pitch);
  }
  /**
   * Get a quaternion that rotates the world-space +Z unit vector to the {@link faceFront} direction.
   *
   * @param target A target `THREE.Quaternion`
   */
  _getWorldFaceFrontQuat(target) {
    if (this.faceFront.distanceToSquared(VEC3_POSITIVE_Z2) < 0.01) {
      return target.identity();
    }
    const [faceFrontAzimuth, faceFrontAltitude] = calcAzimuthAltitude(this.faceFront);
    _eulerA2.set(0, 0.5 * Math.PI + faceFrontAzimuth, faceFrontAltitude, "YZX");
    return target.setFromEuler(_eulerA2);
  }
};
VRMLookAtBoneApplier.type = "bone";
var VRMLookAtExpressionApplier = class {
  /**
   * Create a new {@link VRMLookAtExpressionApplier}.
   *
   * @param expressions A {@link VRMExpressionManager}
   * @param rangeMapHorizontalInner A {@link VRMLookAtRangeMap} used for inner transverse direction
   * @param rangeMapHorizontalOuter A {@link VRMLookAtRangeMap} used for outer transverse direction
   * @param rangeMapVerticalDown A {@link VRMLookAtRangeMap} used for down direction
   * @param rangeMapVerticalUp A {@link VRMLookAtRangeMap} used for up direction
   */
  constructor(expressions, rangeMapHorizontalInner, rangeMapHorizontalOuter, rangeMapVerticalDown, rangeMapVerticalUp) {
    this.expressions = expressions;
    this.rangeMapHorizontalInner = rangeMapHorizontalInner;
    this.rangeMapHorizontalOuter = rangeMapHorizontalOuter;
    this.rangeMapVerticalDown = rangeMapVerticalDown;
    this.rangeMapVerticalUp = rangeMapVerticalUp;
  }
  /**
   * Apply the input angle to its associated VRM model.
   *
   * @param yaw Rotation around Y axis, in degree
   * @param pitch Rotation around X axis, in degree
   */
  applyYawPitch(yaw, pitch) {
    if (pitch < 0) {
      this.expressions.setValue("lookDown", 0);
      this.expressions.setValue("lookUp", this.rangeMapVerticalUp.map(-pitch));
    } else {
      this.expressions.setValue("lookUp", 0);
      this.expressions.setValue("lookDown", this.rangeMapVerticalDown.map(pitch));
    }
    if (yaw < 0) {
      this.expressions.setValue("lookLeft", 0);
      this.expressions.setValue("lookRight", this.rangeMapHorizontalOuter.map(-yaw));
    } else {
      this.expressions.setValue("lookRight", 0);
      this.expressions.setValue("lookLeft", this.rangeMapHorizontalOuter.map(yaw));
    }
  }
  /**
   * @deprecated Use {@link applyYawPitch} instead.
   */
  lookAt(euler) {
    console.warn("VRMLookAtBoneApplier: lookAt() is deprecated. use apply() instead.");
    const yaw = THREE15.MathUtils.RAD2DEG * euler.y;
    const pitch = THREE15.MathUtils.RAD2DEG * euler.x;
    this.applyYawPitch(yaw, pitch);
  }
};
VRMLookAtExpressionApplier.type = "expression";
var VRMLookAtRangeMap = class {
  /**
   * Create a new {@link VRMLookAtRangeMap}.
   *
   * @param inputMaxValue The {@link inputMaxValue} of the map
   * @param outputScale The {@link outputScale} of the map
   */
  constructor(inputMaxValue, outputScale) {
    this.inputMaxValue = inputMaxValue;
    this.outputScale = outputScale;
  }
  /**
   * Evaluate an input value and output a mapped value.
   * @param src The input value
   */
  map(src) {
    return this.outputScale * saturate(src / this.inputMaxValue);
  }
};
var POSSIBLE_SPEC_VERSIONS4 = /* @__PURE__ */ new Set(["1.0", "1.0-beta"]);
var INPUT_MAX_VALUE_MINIMUM = 0.01;
var VRMLookAtLoaderPlugin = class {
  get name() {
    return "VRMLookAtLoaderPlugin";
  }
  constructor(parser, options) {
    this.parser = parser;
    this.helperRoot = options == null ? void 0 : options.helperRoot;
  }
  afterRoot(gltf) {
    return __async2(this, null, function* () {
      const vrmHumanoid = gltf.userData.vrmHumanoid;
      if (vrmHumanoid === null) {
        return;
      } else if (vrmHumanoid === void 0) {
        throw new Error("VRMLookAtLoaderPlugin: vrmHumanoid is undefined. VRMHumanoidLoaderPlugin have to be used first");
      }
      const vrmExpressionManager = gltf.userData.vrmExpressionManager;
      if (vrmExpressionManager === null) {
        return;
      } else if (vrmExpressionManager === void 0) {
        throw new Error(
          "VRMLookAtLoaderPlugin: vrmExpressionManager is undefined. VRMExpressionLoaderPlugin have to be used first"
        );
      }
      gltf.userData.vrmLookAt = yield this._import(gltf, vrmHumanoid, vrmExpressionManager);
    });
  }
  /**
   * Import a {@link VRMLookAt} from a VRM.
   *
   * @param gltf A parsed result of GLTF taken from GLTFLoader
   * @param humanoid A {@link VRMHumanoid} instance that represents the VRM
   * @param expressions A {@link VRMExpressionManager} instance that represents the VRM
   */
  _import(gltf, humanoid, expressions) {
    return __async2(this, null, function* () {
      if (humanoid == null || expressions == null) {
        return null;
      }
      const v1Result = yield this._v1Import(gltf, humanoid, expressions);
      if (v1Result) {
        return v1Result;
      }
      const v0Result = yield this._v0Import(gltf, humanoid, expressions);
      if (v0Result) {
        return v0Result;
      }
      return null;
    });
  }
  _v1Import(gltf, humanoid, expressions) {
    return __async2(this, null, function* () {
      var _a, _b, _c;
      const json = this.parser.json;
      const isVRMUsed = ((_a = json.extensionsUsed) == null ? void 0 : _a.indexOf("VRMC_vrm")) !== -1;
      if (!isVRMUsed) {
        return null;
      }
      const extension = (_b = json.extensions) == null ? void 0 : _b["VRMC_vrm"];
      if (!extension) {
        return null;
      }
      const specVersion = extension.specVersion;
      if (!POSSIBLE_SPEC_VERSIONS4.has(specVersion)) {
        console.warn(`VRMLookAtLoaderPlugin: Unknown VRMC_vrm specVersion "${specVersion}"`);
        return null;
      }
      const schemaLookAt = extension.lookAt;
      if (!schemaLookAt) {
        return null;
      }
      const defaultOutputScale = schemaLookAt.type === "expression" ? 1 : 10;
      const mapHI = this._v1ImportRangeMap(schemaLookAt.rangeMapHorizontalInner, defaultOutputScale);
      const mapHO = this._v1ImportRangeMap(schemaLookAt.rangeMapHorizontalOuter, defaultOutputScale);
      const mapVD = this._v1ImportRangeMap(schemaLookAt.rangeMapVerticalDown, defaultOutputScale);
      const mapVU = this._v1ImportRangeMap(schemaLookAt.rangeMapVerticalUp, defaultOutputScale);
      let applier;
      if (schemaLookAt.type === "expression") {
        applier = new VRMLookAtExpressionApplier(expressions, mapHI, mapHO, mapVD, mapVU);
      } else {
        applier = new VRMLookAtBoneApplier(humanoid, mapHI, mapHO, mapVD, mapVU);
      }
      const lookAt = this._importLookAt(humanoid, applier);
      lookAt.offsetFromHeadBone.fromArray((_c = schemaLookAt.offsetFromHeadBone) != null ? _c : [0, 0.06, 0]);
      return lookAt;
    });
  }
  _v1ImportRangeMap(schemaRangeMap, defaultOutputScale) {
    var _a, _b;
    let inputMaxValue = (_a = schemaRangeMap == null ? void 0 : schemaRangeMap.inputMaxValue) != null ? _a : 90;
    const outputScale = (_b = schemaRangeMap == null ? void 0 : schemaRangeMap.outputScale) != null ? _b : defaultOutputScale;
    if (inputMaxValue < INPUT_MAX_VALUE_MINIMUM) {
      console.warn(
        "VRMLookAtLoaderPlugin: inputMaxValue of a range map is too small. Consider reviewing the range map!"
      );
      inputMaxValue = INPUT_MAX_VALUE_MINIMUM;
    }
    return new VRMLookAtRangeMap(inputMaxValue, outputScale);
  }
  _v0Import(gltf, humanoid, expressions) {
    return __async2(this, null, function* () {
      var _a, _b, _c, _d;
      const json = this.parser.json;
      const vrmExt = (_a = json.extensions) == null ? void 0 : _a.VRM;
      if (!vrmExt) {
        return null;
      }
      const schemaFirstPerson = vrmExt.firstPerson;
      if (!schemaFirstPerson) {
        return null;
      }
      const defaultOutputScale = schemaFirstPerson.lookAtTypeName === "BlendShape" ? 1 : 10;
      const mapHI = this._v0ImportDegreeMap(schemaFirstPerson.lookAtHorizontalInner, defaultOutputScale);
      const mapHO = this._v0ImportDegreeMap(schemaFirstPerson.lookAtHorizontalOuter, defaultOutputScale);
      const mapVD = this._v0ImportDegreeMap(schemaFirstPerson.lookAtVerticalDown, defaultOutputScale);
      const mapVU = this._v0ImportDegreeMap(schemaFirstPerson.lookAtVerticalUp, defaultOutputScale);
      let applier;
      if (schemaFirstPerson.lookAtTypeName === "BlendShape") {
        applier = new VRMLookAtExpressionApplier(expressions, mapHI, mapHO, mapVD, mapVU);
      } else {
        applier = new VRMLookAtBoneApplier(humanoid, mapHI, mapHO, mapVD, mapVU);
      }
      const lookAt = this._importLookAt(humanoid, applier);
      if (schemaFirstPerson.firstPersonBoneOffset) {
        lookAt.offsetFromHeadBone.set(
          (_b = schemaFirstPerson.firstPersonBoneOffset.x) != null ? _b : 0,
          (_c = schemaFirstPerson.firstPersonBoneOffset.y) != null ? _c : 0.06,
          -((_d = schemaFirstPerson.firstPersonBoneOffset.z) != null ? _d : 0)
        );
      } else {
        lookAt.offsetFromHeadBone.set(0, 0.06, 0);
      }
      lookAt.faceFront.set(0, 0, -1);
      if (applier instanceof VRMLookAtBoneApplier) {
        applier.faceFront.set(0, 0, -1);
      }
      return lookAt;
    });
  }
  _v0ImportDegreeMap(schemaDegreeMap, defaultOutputScale) {
    var _a, _b;
    const curve = schemaDegreeMap == null ? void 0 : schemaDegreeMap.curve;
    if (JSON.stringify(curve) !== "[0,0,0,1,1,1,1,0]") {
      console.warn("Curves of LookAtDegreeMap defined in VRM 0.0 are not supported");
    }
    let xRange = (_a = schemaDegreeMap == null ? void 0 : schemaDegreeMap.xRange) != null ? _a : 90;
    const yRange = (_b = schemaDegreeMap == null ? void 0 : schemaDegreeMap.yRange) != null ? _b : defaultOutputScale;
    if (xRange < INPUT_MAX_VALUE_MINIMUM) {
      console.warn("VRMLookAtLoaderPlugin: xRange of a degree map is too small. Consider reviewing the degree map!");
      xRange = INPUT_MAX_VALUE_MINIMUM;
    }
    return new VRMLookAtRangeMap(xRange, yRange);
  }
  _importLookAt(humanoid, applier) {
    const lookAt = new VRMLookAt(humanoid, applier);
    if (this.helperRoot) {
      const helper = new VRMLookAtHelper(lookAt);
      this.helperRoot.add(helper);
      helper.renderOrder = this.helperRoot.renderOrder;
    }
    return lookAt;
  }
};
var VRMLookAtTypeName = {
  Bone: "bone",
  Expression: "expression"
};
function resolveURL(url, path) {
  if (typeof url !== "string" || url === "") return "";
  if (/^https?:\/\//i.test(path) && /^\//.test(url)) {
    path = path.replace(/(^https?:\/\/[^/]+).*/i, "$1");
  }
  if (/^(https?:)?\/\//i.test(url)) return url;
  if (/^data:.*,.*$/i.test(url)) return url;
  if (/^blob:.*$/i.test(url)) return url;
  return path + url;
}
var POSSIBLE_SPEC_VERSIONS5 = /* @__PURE__ */ new Set(["1.0", "1.0-beta"]);
var VRMMetaLoaderPlugin = class {
  get name() {
    return "VRMMetaLoaderPlugin";
  }
  constructor(parser, options) {
    var _a, _b, _c;
    this.parser = parser;
    this.needThumbnailImage = (_a = options == null ? void 0 : options.needThumbnailImage) != null ? _a : false;
    this.acceptLicenseUrls = (_b = options == null ? void 0 : options.acceptLicenseUrls) != null ? _b : ["https://vrm.dev/licenses/1.0/"];
    this.acceptV0Meta = (_c = options == null ? void 0 : options.acceptV0Meta) != null ? _c : true;
  }
  afterRoot(gltf) {
    return __async2(this, null, function* () {
      gltf.userData.vrmMeta = yield this._import(gltf);
    });
  }
  _import(gltf) {
    return __async2(this, null, function* () {
      const v1Result = yield this._v1Import(gltf);
      if (v1Result != null) {
        return v1Result;
      }
      const v0Result = yield this._v0Import(gltf);
      if (v0Result != null) {
        return v0Result;
      }
      return null;
    });
  }
  _v1Import(gltf) {
    return __async2(this, null, function* () {
      var _a, _b, _c;
      const json = this.parser.json;
      const isVRMUsed = ((_a = json.extensionsUsed) == null ? void 0 : _a.indexOf("VRMC_vrm")) !== -1;
      if (!isVRMUsed) {
        return null;
      }
      const extension = (_b = json.extensions) == null ? void 0 : _b["VRMC_vrm"];
      if (extension == null) {
        return null;
      }
      const specVersion = extension.specVersion;
      if (!POSSIBLE_SPEC_VERSIONS5.has(specVersion)) {
        console.warn(`VRMMetaLoaderPlugin: Unknown VRMC_vrm specVersion "${specVersion}"`);
        return null;
      }
      const schemaMeta = extension.meta;
      if (!schemaMeta) {
        return null;
      }
      const licenseUrl = schemaMeta.licenseUrl;
      const acceptLicenseUrlsSet = new Set(this.acceptLicenseUrls);
      if (!acceptLicenseUrlsSet.has(licenseUrl)) {
        throw new Error(`VRMMetaLoaderPlugin: The license url "${licenseUrl}" is not accepted`);
      }
      let thumbnailImage = void 0;
      if (this.needThumbnailImage && schemaMeta.thumbnailImage != null) {
        thumbnailImage = (_c = yield this._extractGLTFImage(schemaMeta.thumbnailImage)) != null ? _c : void 0;
      }
      return {
        metaVersion: "1",
        name: schemaMeta.name,
        version: schemaMeta.version,
        authors: schemaMeta.authors,
        copyrightInformation: schemaMeta.copyrightInformation,
        contactInformation: schemaMeta.contactInformation,
        references: schemaMeta.references,
        thirdPartyLicenses: schemaMeta.thirdPartyLicenses,
        thumbnailImage,
        licenseUrl: schemaMeta.licenseUrl,
        avatarPermission: schemaMeta.avatarPermission,
        allowExcessivelyViolentUsage: schemaMeta.allowExcessivelyViolentUsage,
        allowExcessivelySexualUsage: schemaMeta.allowExcessivelySexualUsage,
        commercialUsage: schemaMeta.commercialUsage,
        allowPoliticalOrReligiousUsage: schemaMeta.allowPoliticalOrReligiousUsage,
        allowAntisocialOrHateUsage: schemaMeta.allowAntisocialOrHateUsage,
        creditNotation: schemaMeta.creditNotation,
        allowRedistribution: schemaMeta.allowRedistribution,
        modification: schemaMeta.modification,
        otherLicenseUrl: schemaMeta.otherLicenseUrl
      };
    });
  }
  _v0Import(gltf) {
    return __async2(this, null, function* () {
      var _a;
      const json = this.parser.json;
      const vrmExt = (_a = json.extensions) == null ? void 0 : _a.VRM;
      if (!vrmExt) {
        return null;
      }
      const schemaMeta = vrmExt.meta;
      if (!schemaMeta) {
        return null;
      }
      if (!this.acceptV0Meta) {
        throw new Error("VRMMetaLoaderPlugin: Attempted to load VRM0.0 meta but acceptV0Meta is false");
      }
      let texture;
      if (this.needThumbnailImage && schemaMeta.texture != null && schemaMeta.texture !== -1) {
        texture = yield this.parser.getDependency("texture", schemaMeta.texture);
      }
      return {
        metaVersion: "0",
        allowedUserName: schemaMeta.allowedUserName,
        author: schemaMeta.author,
        commercialUssageName: schemaMeta.commercialUssageName,
        contactInformation: schemaMeta.contactInformation,
        licenseName: schemaMeta.licenseName,
        otherLicenseUrl: schemaMeta.otherLicenseUrl,
        otherPermissionUrl: schemaMeta.otherPermissionUrl,
        reference: schemaMeta.reference,
        sexualUssageName: schemaMeta.sexualUssageName,
        texture: texture != null ? texture : void 0,
        title: schemaMeta.title,
        version: schemaMeta.version,
        violentUssageName: schemaMeta.violentUssageName
      };
    });
  }
  _extractGLTFImage(index) {
    return __async2(this, null, function* () {
      var _a;
      const json = this.parser.json;
      const source = (_a = json.images) == null ? void 0 : _a[index];
      if (source == null) {
        console.warn(
          `VRMMetaLoaderPlugin: Attempt to use images[${index}] of glTF as a thumbnail but the image doesn't exist`
        );
        return null;
      }
      let sourceURI = source.uri;
      if (source.bufferView != null) {
        const bufferView = yield this.parser.getDependency("bufferView", source.bufferView);
        const blob = new Blob([bufferView], { type: source.mimeType });
        sourceURI = URL.createObjectURL(blob);
      }
      if (sourceURI == null) {
        console.warn(
          `VRMMetaLoaderPlugin: Attempt to use images[${index}] of glTF as a thumbnail but the image couldn't load properly`
        );
        return null;
      }
      const loader = new THREE16.ImageLoader();
      return yield loader.loadAsync(resolveURL(sourceURI, this.parser.options.path)).catch((error) => {
        console.error(error);
        console.warn("VRMMetaLoaderPlugin: Failed to load a thumbnail image");
        return null;
      });
    });
  }
};
var VRMCore = class {
  /**
   * Create a new VRM instance.
   *
   * @param params {@link VRMParameters} that represents components of the VRM
   */
  constructor(params) {
    this.scene = params.scene;
    this.meta = params.meta;
    this.humanoid = params.humanoid;
    this.expressionManager = params.expressionManager;
    this.firstPerson = params.firstPerson;
    this.lookAt = params.lookAt;
  }
  /**
   * **You need to call this on your update loop.**
   *
   * This function updates every VRM components.
   *
   * @param delta deltaTime
   */
  update(delta) {
    this.humanoid.update();
    if (this.lookAt) {
      this.lookAt.update(delta);
    }
    if (this.expressionManager) {
      this.expressionManager.update();
    }
  }
};
var VRMCoreLoaderPlugin = class {
  get name() {
    return "VRMC_vrm";
  }
  constructor(parser, options) {
    var _a, _b, _c, _d, _e;
    this.parser = parser;
    const helperRoot = options == null ? void 0 : options.helperRoot;
    const autoUpdateHumanBones = options == null ? void 0 : options.autoUpdateHumanBones;
    this.expressionPlugin = (_a = options == null ? void 0 : options.expressionPlugin) != null ? _a : new VRMExpressionLoaderPlugin(parser);
    this.firstPersonPlugin = (_b = options == null ? void 0 : options.firstPersonPlugin) != null ? _b : new VRMFirstPersonLoaderPlugin(parser);
    this.humanoidPlugin = (_c = options == null ? void 0 : options.humanoidPlugin) != null ? _c : new VRMHumanoidLoaderPlugin(parser, { helperRoot, autoUpdateHumanBones });
    this.lookAtPlugin = (_d = options == null ? void 0 : options.lookAtPlugin) != null ? _d : new VRMLookAtLoaderPlugin(parser, { helperRoot });
    this.metaPlugin = (_e = options == null ? void 0 : options.metaPlugin) != null ? _e : new VRMMetaLoaderPlugin(parser);
  }
  afterRoot(gltf) {
    return __async2(this, null, function* () {
      yield this.metaPlugin.afterRoot(gltf);
      yield this.humanoidPlugin.afterRoot(gltf);
      yield this.expressionPlugin.afterRoot(gltf);
      yield this.lookAtPlugin.afterRoot(gltf);
      yield this.firstPersonPlugin.afterRoot(gltf);
      const meta = gltf.userData.vrmMeta;
      const humanoid = gltf.userData.vrmHumanoid;
      if (meta && humanoid) {
        const vrmCore = new VRMCore({
          scene: gltf.scene,
          expressionManager: gltf.userData.vrmExpressionManager,
          firstPerson: gltf.userData.vrmFirstPerson,
          humanoid,
          lookAt: gltf.userData.vrmLookAt,
          meta
        });
        gltf.userData.vrmCore = vrmCore;
      }
    });
  }
};

// src/VRM.ts
var VRM = class extends VRMCore {
  /**
   * Create a new VRM instance.
   *
   * @param params {@link VRMParameters} that represents components of the VRM
   */
  constructor(params) {
    super(params);
    this.materials = params.materials;
    this.springBoneManager = params.springBoneManager;
    this.nodeConstraintManager = params.nodeConstraintManager;
  }
  /**
   * **You need to call this on your update loop.**
   *
   * This function updates every VRM components.
   *
   * @param delta deltaTime
   */
  update(delta) {
    super.update(delta);
    if (this.nodeConstraintManager) {
      this.nodeConstraintManager.update();
    }
    if (this.springBoneManager) {
      this.springBoneManager.update(delta);
    }
    if (this.materials) {
      this.materials.forEach((material) => {
        if (material.update) {
          material.update(delta);
        }
      });
    }
  }
};

// ../three-vrm-materials-mtoon/lib/three-vrm-materials-mtoon.module.js
const THREE52 = await importShared('three');

const THREE22 = await importShared('three');

const THREE17 = await importShared('three');

const THREE42 = await importShared('three');

const THREE32 = await importShared('three');

var __defProp = Object.defineProperty;
var vrmOwnPropertySymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var vrmDefineEnumerableProperty = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      vrmDefineEnumerableProperty(a, prop, b[prop]);
  if (vrmOwnPropertySymbols)
    for (var prop of vrmOwnPropertySymbols(b)) {
      if (__propIsEnum.call(b, prop))
        vrmDefineEnumerableProperty(a, prop, b[prop]);
    }
  return a;
};
var __async3 = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};
var colorSpaceEncodingMap = {
  // eslint-disable-next-line @typescript-eslint/naming-convention
  "": 3e3,
  srgb: 3001
};
function setTextureColorSpace(texture, colorSpace) {
  if (parseInt(THREE17.REVISION, 10) >= 152) {
    texture.colorSpace = colorSpace;
  } else {
    texture.encoding = colorSpaceEncodingMap[colorSpace];
  }
}
var GLTFMToonMaterialParamsAssignHelper = class {
  get pending() {
    return Promise.all(this._pendings);
  }
  constructor(parser, materialParams) {
    this._parser = parser;
    this._materialParams = materialParams;
    this._pendings = [];
  }
  assignPrimitive(key, value) {
    if (value != null) {
      this._materialParams[key] = value;
    }
  }
  assignColor(key, value, convertSRGBToLinear) {
    if (value != null) {
      const color = new THREE22.Color().fromArray(value);
      if (convertSRGBToLinear) {
        color.convertSRGBToLinear();
      }
      this._materialParams[key] = color;
    }
  }
  assignTexture(key, schemaTexture, isColorTexture) {
    return __async3(this, null, function* () {
      const promise = (() => __async3(this, null, function* () {
        if (schemaTexture != null) {
          const texture = yield this._parser.assignTexture(this._materialParams, key, schemaTexture);
          if (texture == null) {
            console.warn(
              "GLTFMToonMaterialParamsAssignHelper: Failed to load texture. The rendering result may be wrong"
            );
            return;
          }
          if (isColorTexture) {
            setTextureColorSpace(texture, "srgb");
          }
        }
      }))();
      this._pendings.push(promise);
      return promise;
    });
  }
  assignTextureByIndex(key, textureIndex, isColorTexture) {
    return __async3(this, null, function* () {
      return this.assignTexture(key, textureIndex != null ? { index: textureIndex } : void 0, isColorTexture);
    });
  }
};
var mtoon_default = "// #define PHONG\n\nvarying vec3 vViewPosition;\n\n#ifndef FLAT_SHADED\n  varying vec3 vNormal;\n#endif\n\n#include <common>\n\n// #include <uv_pars_vertex>\n#ifdef MTOON_USE_UV\n  varying vec2 vUv;\n\n  // COMPAT: pre-r151 uses a common uvTransform\n  #if THREE_VRM_THREE_REVISION < 151\n    uniform mat3 uvTransform;\n  #endif\n#endif\n\n// #include <uv2_pars_vertex>\n// COMAPT: pre-r151 uses uv2 for lightMap and aoMap\n#if THREE_VRM_THREE_REVISION < 151\n  #if defined( USE_LIGHTMAP ) || defined( USE_AOMAP )\n    attribute vec2 uv2;\n    varying vec2 vUv2;\n    uniform mat3 uv2Transform;\n  #endif\n#endif\n\n// #include <displacementmap_pars_vertex>\n// #include <envmap_pars_vertex>\n#include <color_pars_vertex>\n#include <fog_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\n#include <shadowmap_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\n\n#ifdef USE_OUTLINEWIDTHMULTIPLYTEXTURE\n  uniform sampler2D outlineWidthMultiplyTexture;\n  uniform mat3 outlineWidthMultiplyTextureUvTransform;\n#endif\n\nuniform float outlineWidthFactor;\n\nvoid main() {\n\n  // #include <uv_vertex>\n  #ifdef MTOON_USE_UV\n    // COMPAT: pre-r151 uses a common uvTransform\n    #if THREE_VRM_THREE_REVISION >= 151\n      vUv = uv;\n    #else\n      vUv = ( uvTransform * vec3( uv, 1 ) ).xy;\n    #endif\n  #endif\n\n  // #include <uv2_vertex>\n  // COMAPT: pre-r151 uses uv2 for lightMap and aoMap\n  #if THREE_VRM_THREE_REVISION < 151\n    #if defined( USE_LIGHTMAP ) || defined( USE_AOMAP )\n      vUv2 = ( uv2Transform * vec3( uv2, 1 ) ).xy;\n    #endif\n  #endif\n\n  #include <color_vertex>\n\n  #include <beginnormal_vertex>\n  #include <morphnormal_vertex>\n  #include <skinbase_vertex>\n  #include <skinnormal_vertex>\n\n  // we need this to compute the outline properly\n  objectNormal = normalize( objectNormal );\n\n  #include <defaultnormal_vertex>\n\n  #ifndef FLAT_SHADED // Normal computed with derivatives when FLAT_SHADED\n    vNormal = normalize( transformedNormal );\n  #endif\n\n  #include <begin_vertex>\n\n  #include <morphtarget_vertex>\n  #include <skinning_vertex>\n  // #include <displacementmap_vertex>\n  #include <project_vertex>\n  #include <logdepthbuf_vertex>\n  #include <clipping_planes_vertex>\n\n  vViewPosition = - mvPosition.xyz;\n\n  #ifdef OUTLINE\n    float worldNormalLength = length( transformedNormal );\n    vec3 outlineOffset = outlineWidthFactor * worldNormalLength * objectNormal;\n\n    #ifdef USE_OUTLINEWIDTHMULTIPLYTEXTURE\n      vec2 outlineWidthMultiplyTextureUv = ( outlineWidthMultiplyTextureUvTransform * vec3( vUv, 1 ) ).xy;\n      float outlineTex = texture2D( outlineWidthMultiplyTexture, outlineWidthMultiplyTextureUv ).g;\n      outlineOffset *= outlineTex;\n    #endif\n\n    #ifdef OUTLINE_WIDTH_SCREEN\n      outlineOffset *= vViewPosition.z / projectionMatrix[ 1 ].y;\n    #endif\n\n    gl_Position = projectionMatrix * modelViewMatrix * vec4( outlineOffset + transformed, 1.0 );\n\n    gl_Position.z += 1E-6 * gl_Position.w; // anti-artifact magic\n  #endif\n\n  #include <worldpos_vertex>\n  // #include <envmap_vertex>\n  #include <shadowmap_vertex>\n  #include <fog_vertex>\n\n}";
var mtoon_default2 = "// #define PHONG\n\nuniform vec3 litFactor;\n\nuniform float opacity;\n\nuniform vec3 shadeColorFactor;\n#ifdef USE_SHADEMULTIPLYTEXTURE\n  uniform sampler2D shadeMultiplyTexture;\n  uniform mat3 shadeMultiplyTextureUvTransform;\n#endif\n\nuniform float shadingShiftFactor;\nuniform float shadingToonyFactor;\n\n#ifdef USE_SHADINGSHIFTTEXTURE\n  uniform sampler2D shadingShiftTexture;\n  uniform mat3 shadingShiftTextureUvTransform;\n  uniform float shadingShiftTextureScale;\n#endif\n\nuniform float giEqualizationFactor;\n\nuniform vec3 parametricRimColorFactor;\n#ifdef USE_RIMMULTIPLYTEXTURE\n  uniform sampler2D rimMultiplyTexture;\n  uniform mat3 rimMultiplyTextureUvTransform;\n#endif\nuniform float rimLightingMixFactor;\nuniform float parametricRimFresnelPowerFactor;\nuniform float parametricRimLiftFactor;\n\n#ifdef USE_MATCAPTEXTURE\n  uniform vec3 matcapFactor;\n  uniform sampler2D matcapTexture;\n  uniform mat3 matcapTextureUvTransform;\n#endif\n\nuniform vec3 emissive;\nuniform float emissiveIntensity;\n\nuniform vec3 outlineColorFactor;\nuniform float outlineLightingMixFactor;\n\n#ifdef USE_UVANIMATIONMASKTEXTURE\n  uniform sampler2D uvAnimationMaskTexture;\n  uniform mat3 uvAnimationMaskTextureUvTransform;\n#endif\n\nuniform float uvAnimationScrollXOffset;\nuniform float uvAnimationScrollYOffset;\nuniform float uvAnimationRotationPhase;\n\n#include <common>\n#include <packing>\n#include <dithering_pars_fragment>\n#include <color_pars_fragment>\n\n// #include <uv_pars_fragment>\n#if ( defined( MTOON_USE_UV ) && !defined( MTOON_UVS_VERTEX_ONLY ) )\n  varying vec2 vUv;\n#endif\n\n// #include <uv2_pars_fragment>\n// COMAPT: pre-r151 uses uv2 for lightMap and aoMap\n#if THREE_VRM_THREE_REVISION < 151\n  #if defined( USE_LIGHTMAP ) || defined( USE_AOMAP )\n    varying vec2 vUv2;\n  #endif\n#endif\n\n#include <map_pars_fragment>\n\n#ifdef USE_MAP\n  uniform mat3 mapUvTransform;\n#endif\n\n// #include <alphamap_pars_fragment>\n\n#include <alphatest_pars_fragment>\n\n#include <aomap_pars_fragment>\n// #include <lightmap_pars_fragment>\n#include <emissivemap_pars_fragment>\n\n#ifdef USE_EMISSIVEMAP\n  uniform mat3 emissiveMapUvTransform;\n#endif\n\n// #include <envmap_common_pars_fragment>\n// #include <envmap_pars_fragment>\n// #include <cube_uv_reflection_fragment>\n#include <fog_pars_fragment>\n\n// #include <bsdfs>\n// COMPAT: pre-r151 doesn't have BRDF_Lambert in <common>\n#if THREE_VRM_THREE_REVISION < 151\n  vec3 BRDF_Lambert( const in vec3 diffuseColor ) {\n    return RECIPROCAL_PI * diffuseColor;\n  }\n#endif\n\n#include <lights_pars_begin>\n\n#include <normal_pars_fragment>\n\n// #include <lights_phong_pars_fragment>\nvarying vec3 vViewPosition;\n\nstruct MToonMaterial {\n  vec3 diffuseColor;\n  vec3 shadeColor;\n  float shadingShift;\n};\n\nfloat linearstep( float a, float b, float t ) {\n  return clamp( ( t - a ) / ( b - a ), 0.0, 1.0 );\n}\n\n/**\n * Convert NdotL into toon shading factor using shadingShift and shadingToony\n */\nfloat getShading(\n  const in float dotNL,\n  const in float shadow,\n  const in float shadingShift\n) {\n  float shading = dotNL;\n  shading = shading + shadingShift;\n  shading = linearstep( -1.0 + shadingToonyFactor, 1.0 - shadingToonyFactor, shading );\n  shading *= shadow;\n  return shading;\n}\n\n/**\n * Mix diffuseColor and shadeColor using shading factor and light color\n */\nvec3 getDiffuse(\n  const in MToonMaterial material,\n  const in float shading,\n  in vec3 lightColor\n) {\n  #ifdef DEBUG_LITSHADERATE\n    return vec3( BRDF_Lambert( shading * lightColor ) );\n  #endif\n\n  vec3 col = lightColor * BRDF_Lambert( mix( material.shadeColor, material.diffuseColor, shading ) );\n\n  // The \"comment out if you want to PBR absolutely\" line\n  #ifdef V0_COMPAT_SHADE\n    col = min( col, material.diffuseColor );\n  #endif\n\n  return col;\n}\n\n// COMPAT: pre-r156 uses a struct GeometricContext\n#if THREE_VRM_THREE_REVISION >= 157\n  void RE_Direct_MToon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in MToonMaterial material, const in float shadow, inout ReflectedLight reflectedLight ) {\n    float dotNL = clamp( dot( geometryNormal, directLight.direction ), -1.0, 1.0 );\n    vec3 irradiance = directLight.color;\n\n    // directSpecular will be used for rim lighting, not an actual specular\n    reflectedLight.directSpecular += irradiance;\n\n    irradiance *= dotNL;\n\n    float shading = getShading( dotNL, shadow, material.shadingShift );\n\n    // toon shaded diffuse\n    reflectedLight.directDiffuse += getDiffuse( material, shading, directLight.color );\n  }\n\n  void RE_IndirectDiffuse_MToon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in MToonMaterial material, inout ReflectedLight reflectedLight ) {\n    // indirect diffuse will use diffuseColor, no shadeColor involved\n    reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n\n    // directSpecular will be used for rim lighting, not an actual specular\n    reflectedLight.directSpecular += irradiance;\n  }\n#else\n  void RE_Direct_MToon( const in IncidentLight directLight, const in GeometricContext geometry, const in MToonMaterial material, const in float shadow, inout ReflectedLight reflectedLight ) {\n    float dotNL = clamp( dot( geometry.normal, directLight.direction ), -1.0, 1.0 );\n    vec3 irradiance = directLight.color;\n\n    // directSpecular will be used for rim lighting, not an actual specular\n    reflectedLight.directSpecular += irradiance;\n\n    irradiance *= dotNL;\n\n    float shading = getShading( dotNL, shadow, material.shadingShift );\n\n    // toon shaded diffuse\n    reflectedLight.directDiffuse += getDiffuse( material, shading, directLight.color );\n  }\n\n  void RE_IndirectDiffuse_MToon( const in vec3 irradiance, const in GeometricContext geometry, const in MToonMaterial material, inout ReflectedLight reflectedLight ) {\n    // indirect diffuse will use diffuseColor, no shadeColor involved\n    reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n\n    // directSpecular will be used for rim lighting, not an actual specular\n    reflectedLight.directSpecular += irradiance;\n  }\n#endif\n\n#define RE_Direct RE_Direct_MToon\n#define RE_IndirectDiffuse RE_IndirectDiffuse_MToon\n#define Material_LightProbeLOD( material ) (0)\n\n#include <shadowmap_pars_fragment>\n// #include <bumpmap_pars_fragment>\n\n// #include <normalmap_pars_fragment>\n#ifdef USE_NORMALMAP\n\n  uniform sampler2D normalMap;\n  uniform mat3 normalMapUvTransform;\n  uniform vec2 normalScale;\n\n#endif\n\n// COMPAT: pre-r151\n// USE_NORMALMAP_OBJECTSPACE used to be OBJECTSPACE_NORMALMAP in pre-r151\n#if defined( USE_NORMALMAP_OBJECTSPACE ) || defined( OBJECTSPACE_NORMALMAP )\n\n  uniform mat3 normalMatrix;\n\n#endif\n\n// COMPAT: pre-r151\n// USE_NORMALMAP_TANGENTSPACE used to be TANGENTSPACE_NORMALMAP in pre-r151\n#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( TANGENTSPACE_NORMALMAP ) )\n\n  // Per-Pixel Tangent Space Normal Mapping\n  // http://hacksoflife.blogspot.ch/2009/11/per-pixel-tangent-space-normal-mapping.html\n\n  // three-vrm specific change: it requires `uv` as an input in order to support uv scrolls\n\n  // Temporary compat against shader change @ Three.js r126, r151\n  #if THREE_VRM_THREE_REVISION >= 151\n\n    mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {\n\n      vec3 q0 = dFdx( eye_pos.xyz );\n      vec3 q1 = dFdy( eye_pos.xyz );\n      vec2 st0 = dFdx( uv.st );\n      vec2 st1 = dFdy( uv.st );\n\n      vec3 N = surf_norm;\n\n      vec3 q1perp = cross( q1, N );\n      vec3 q0perp = cross( N, q0 );\n\n      vec3 T = q1perp * st0.x + q0perp * st1.x;\n      vec3 B = q1perp * st0.y + q0perp * st1.y;\n\n      float det = max( dot( T, T ), dot( B, B ) );\n      float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );\n\n      return mat3( T * scale, B * scale, N );\n\n    }\n\n  #else\n\n    vec3 perturbNormal2Arb( vec2 uv, vec3 eye_pos, vec3 surf_norm, vec3 mapN, float faceDirection ) {\n\n      vec3 q0 = vec3( dFdx( eye_pos.x ), dFdx( eye_pos.y ), dFdx( eye_pos.z ) );\n      vec3 q1 = vec3( dFdy( eye_pos.x ), dFdy( eye_pos.y ), dFdy( eye_pos.z ) );\n      vec2 st0 = dFdx( uv.st );\n      vec2 st1 = dFdy( uv.st );\n\n      vec3 N = normalize( surf_norm );\n\n      vec3 q1perp = cross( q1, N );\n      vec3 q0perp = cross( N, q0 );\n\n      vec3 T = q1perp * st0.x + q0perp * st1.x;\n      vec3 B = q1perp * st0.y + q0perp * st1.y;\n\n      // three-vrm specific change: Workaround for the issue that happens when delta of uv = 0.0\n      // TODO: Is this still required? Or shall I make a PR about it?\n      if ( length( T ) == 0.0 || length( B ) == 0.0 ) {\n        return surf_norm;\n      }\n\n      float det = max( dot( T, T ), dot( B, B ) );\n      float scale = ( det == 0.0 ) ? 0.0 : faceDirection * inversesqrt( det );\n\n      return normalize( T * ( mapN.x * scale ) + B * ( mapN.y * scale ) + N * mapN.z );\n\n    }\n\n  #endif\n\n#endif\n\n// #include <specularmap_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\n\n// == post correction ==========================================================\nvoid postCorrection() {\n  #include <tonemapping_fragment>\n  #include <colorspace_fragment>\n  #include <fog_fragment>\n  #include <premultiplied_alpha_fragment>\n  #include <dithering_fragment>\n}\n\n// == main procedure ===========================================================\nvoid main() {\n  #include <clipping_planes_fragment>\n\n  vec2 uv = vec2(0.5, 0.5);\n\n  #if ( defined( MTOON_USE_UV ) && !defined( MTOON_UVS_VERTEX_ONLY ) )\n    uv = vUv;\n\n    float uvAnimMask = 1.0;\n    #ifdef USE_UVANIMATIONMASKTEXTURE\n      vec2 uvAnimationMaskTextureUv = ( uvAnimationMaskTextureUvTransform * vec3( uv, 1 ) ).xy;\n      uvAnimMask = texture2D( uvAnimationMaskTexture, uvAnimationMaskTextureUv ).b;\n    #endif\n\n    float uvRotCos = cos( uvAnimationRotationPhase * uvAnimMask );\n    float uvRotSin = sin( uvAnimationRotationPhase * uvAnimMask );\n    uv = mat2( uvRotCos, -uvRotSin, uvRotSin, uvRotCos ) * ( uv - 0.5 ) + 0.5;\n    uv = uv + vec2( uvAnimationScrollXOffset, uvAnimationScrollYOffset ) * uvAnimMask;\n  #endif\n\n  #ifdef DEBUG_UV\n    gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );\n    #if ( defined( MTOON_USE_UV ) && !defined( MTOON_UVS_VERTEX_ONLY ) )\n      gl_FragColor = vec4( uv, 0.0, 1.0 );\n    #endif\n    return;\n  #endif\n\n  vec4 diffuseColor = vec4( litFactor, opacity );\n  ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );\n  vec3 totalEmissiveRadiance = emissive * emissiveIntensity;\n\n  #include <logdepthbuf_fragment>\n\n  // #include <map_fragment>\n  #ifdef USE_MAP\n    vec2 mapUv = ( mapUvTransform * vec3( uv, 1 ) ).xy;\n    vec4 sampledDiffuseColor = texture2D( map, mapUv );\n    #ifdef DECODE_VIDEO_TEXTURE\n      sampledDiffuseColor = vec4( mix( pow( sampledDiffuseColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), sampledDiffuseColor.rgb * 0.0773993808, vec3( lessThanEqual( sampledDiffuseColor.rgb, vec3( 0.04045 ) ) ) ), sampledDiffuseColor.w );\n    #endif\n    diffuseColor *= sampledDiffuseColor;\n  #endif\n\n  // #include <color_fragment>\n  #if ( defined( USE_COLOR ) && !defined( IGNORE_VERTEX_COLOR ) )\n    diffuseColor.rgb *= vColor;\n  #endif\n\n  // #include <alphamap_fragment>\n\n  #include <alphatest_fragment>\n\n  // #include <specularmap_fragment>\n\n  // #include <normal_fragment_begin>\n  float faceDirection = gl_FrontFacing ? 1.0 : -1.0;\n\n  #ifdef FLAT_SHADED\n\n    vec3 fdx = dFdx( vViewPosition );\n    vec3 fdy = dFdy( vViewPosition );\n    vec3 normal = normalize( cross( fdx, fdy ) );\n\n  #else\n\n    vec3 normal = normalize( vNormal );\n\n    #ifdef DOUBLE_SIDED\n\n      normal *= faceDirection;\n\n    #endif\n\n  #endif\n\n  #ifdef USE_NORMALMAP\n\n    vec2 normalMapUv = ( normalMapUvTransform * vec3( uv, 1 ) ).xy;\n\n  #endif\n\n  #ifdef USE_NORMALMAP_TANGENTSPACE\n\n    #ifdef USE_TANGENT\n\n      mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );\n\n    #else\n\n      mat3 tbn = getTangentFrame( - vViewPosition, normal, normalMapUv );\n\n    #endif\n\n    #if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )\n\n      tbn[0] *= faceDirection;\n      tbn[1] *= faceDirection;\n\n    #endif\n\n  #endif\n\n  #ifdef USE_CLEARCOAT_NORMALMAP\n\n    #ifdef USE_TANGENT\n\n      mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );\n\n    #else\n\n      mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );\n\n    #endif\n\n    #if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )\n\n      tbn2[0] *= faceDirection;\n      tbn2[1] *= faceDirection;\n\n    #endif\n\n  #endif\n\n  // non perturbed normal for clearcoat among others\n\n  vec3 nonPerturbedNormal = normal;\n\n  #ifdef OUTLINE\n    normal *= -1.0;\n  #endif\n\n  // #include <normal_fragment_maps>\n\n  // COMPAT: pre-r151\n  // USE_NORMALMAP_OBJECTSPACE used to be OBJECTSPACE_NORMALMAP in pre-r151\n  #if defined( USE_NORMALMAP_OBJECTSPACE ) || defined( OBJECTSPACE_NORMALMAP )\n\n    normal = texture2D( normalMap, normalMapUv ).xyz * 2.0 - 1.0; // overrides both flatShading and attribute normals\n\n    #ifdef FLIP_SIDED\n\n      normal = - normal;\n\n    #endif\n\n    #ifdef DOUBLE_SIDED\n\n      normal = normal * faceDirection;\n\n    #endif\n\n    normal = normalize( normalMatrix * normal );\n\n  // COMPAT: pre-r151\n  // USE_NORMALMAP_TANGENTSPACE used to be TANGENTSPACE_NORMALMAP in pre-r151\n  #elif defined( USE_NORMALMAP_TANGENTSPACE ) || defined( TANGENTSPACE_NORMALMAP )\n\n    vec3 mapN = texture2D( normalMap, normalMapUv ).xyz * 2.0 - 1.0;\n    mapN.xy *= normalScale;\n\n    // COMPAT: pre-r151\n    #if THREE_VRM_THREE_REVISION >= 151 || defined( USE_TANGENT )\n\n      normal = normalize( tbn * mapN );\n\n    #else\n\n      normal = perturbNormal2Arb( uv, -vViewPosition, normal, mapN, faceDirection );\n\n    #endif\n\n  #endif\n\n  // #include <emissivemap_fragment>\n  #ifdef USE_EMISSIVEMAP\n    vec2 emissiveMapUv = ( emissiveMapUvTransform * vec3( uv, 1 ) ).xy;\n    totalEmissiveRadiance *= texture2D( emissiveMap, emissiveMapUv ).rgb;\n  #endif\n\n  #ifdef DEBUG_NORMAL\n    gl_FragColor = vec4( 0.5 + 0.5 * normal, 1.0 );\n    return;\n  #endif\n\n  // -- MToon: lighting --------------------------------------------------------\n  // accumulation\n  // #include <lights_phong_fragment>\n  MToonMaterial material;\n\n  material.diffuseColor = diffuseColor.rgb;\n\n  material.shadeColor = shadeColorFactor;\n  #ifdef USE_SHADEMULTIPLYTEXTURE\n    vec2 shadeMultiplyTextureUv = ( shadeMultiplyTextureUvTransform * vec3( uv, 1 ) ).xy;\n    material.shadeColor *= texture2D( shadeMultiplyTexture, shadeMultiplyTextureUv ).rgb;\n  #endif\n\n  #if ( defined( USE_COLOR ) && !defined( IGNORE_VERTEX_COLOR ) )\n    material.shadeColor.rgb *= vColor;\n  #endif\n\n  material.shadingShift = shadingShiftFactor;\n  #ifdef USE_SHADINGSHIFTTEXTURE\n    vec2 shadingShiftTextureUv = ( shadingShiftTextureUvTransform * vec3( uv, 1 ) ).xy;\n    material.shadingShift += texture2D( shadingShiftTexture, shadingShiftTextureUv ).r * shadingShiftTextureScale;\n  #endif\n\n  // #include <lights_fragment_begin>\n\n  // MToon Specific changes:\n  // Since we want to take shadows into account of shading instead of irradiance,\n  // we had to modify the codes that multiplies the results of shadowmap into color of direct lights.\n\n  // COMPAT: pre-r156 uses a struct GeometricContext\n  #if THREE_VRM_THREE_REVISION >= 157\n    vec3 geometryPosition = - vViewPosition;\n    vec3 geometryNormal = normal;\n    vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );\n\n    vec3 geometryClearcoatNormal;\n\n    #ifdef USE_CLEARCOAT\n\n      geometryClearcoatNormal = clearcoatNormal;\n\n    #endif\n  #else\n    GeometricContext geometry;\n\n    geometry.position = - vViewPosition;\n    geometry.normal = normal;\n    geometry.viewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );\n\n    #ifdef USE_CLEARCOAT\n\n      geometry.clearcoatNormal = clearcoatNormal;\n\n    #endif\n  #endif\n\n  IncidentLight directLight;\n\n  // since these variables will be used in unrolled loop, we have to define in prior\n  float shadow;\n\n  #if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )\n\n    PointLight pointLight;\n    #if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0\n    PointLightShadow pointLightShadow;\n    #endif\n\n    #pragma unroll_loop_start\n    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {\n\n      pointLight = pointLights[ i ];\n\n      // COMPAT: pre-r156 uses a struct GeometricContext\n      #if THREE_VRM_THREE_REVISION >= 157\n        getPointLightInfo( pointLight, geometryPosition, directLight );\n      #else\n        getPointLightInfo( pointLight, geometry, directLight );\n      #endif\n\n      shadow = 1.0;\n      #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )\n      pointLightShadow = pointLightShadows[ i ];\n      // COMPAT: pre-r166\n      // r166 introduced shadowIntensity\n      #if THREE_VRM_THREE_REVISION >= 166\n        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;\n      #else\n        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;\n      #endif\n      #endif\n\n      // COMPAT: pre-r156 uses a struct GeometricContext\n      #if THREE_VRM_THREE_REVISION >= 157\n        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, shadow, reflectedLight );\n      #else\n        RE_Direct( directLight, geometry, material, shadow, reflectedLight );\n      #endif\n\n    }\n    #pragma unroll_loop_end\n\n  #endif\n\n  #if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )\n\n    SpotLight spotLight;\n    // COMPAT: pre-r144 uses NUM_SPOT_LIGHT_SHADOWS, r144+ uses NUM_SPOT_LIGHT_COORDS\n    #if THREE_VRM_THREE_REVISION >= 144\n      #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_COORDS > 0\n      SpotLightShadow spotLightShadow;\n      #endif\n    #elif defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0\n    SpotLightShadow spotLightShadow;\n    #endif\n\n    #pragma unroll_loop_start\n    for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {\n\n      spotLight = spotLights[ i ];\n\n      // COMPAT: pre-r156 uses a struct GeometricContext\n      #if THREE_VRM_THREE_REVISION >= 157\n        getSpotLightInfo( spotLight, geometryPosition, directLight );\n      #else\n        getSpotLightInfo( spotLight, geometry, directLight );\n      #endif\n\n      shadow = 1.0;\n      // COMPAT: pre-r144 uses NUM_SPOT_LIGHT_SHADOWS and vSpotShadowCoord, r144+ uses NUM_SPOT_LIGHT_COORDS and vSpotLightCoord\n      // COMPAT: pre-r166 does not have shadowIntensity, r166+ has shadowIntensity\n      #if THREE_VRM_THREE_REVISION >= 166\n        #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_COORDS )\n        spotLightShadow = spotLightShadows[ i ];\n        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;\n        #endif\n      #elif THREE_VRM_THREE_REVISION >= 144\n        #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_COORDS )\n        spotLightShadow = spotLightShadows[ i ];\n        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;\n        #endif\n      #elif defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )\n      spotLightShadow = spotLightShadows[ i ];\n      shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotShadowCoord[ i ] ) : 1.0;\n      #endif\n\n      // COMPAT: pre-r156 uses a struct GeometricContext\n      #if THREE_VRM_THREE_REVISION >= 157\n        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, shadow, reflectedLight );\n      #else\n        RE_Direct( directLight, geometry, material, shadow, reflectedLight );\n      #endif\n\n    }\n    #pragma unroll_loop_end\n\n  #endif\n\n  #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )\n\n    DirectionalLight directionalLight;\n    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n    DirectionalLightShadow directionalLightShadow;\n    #endif\n\n    #pragma unroll_loop_start\n    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {\n\n      directionalLight = directionalLights[ i ];\n\n      // COMPAT: pre-r156 uses a struct GeometricContext\n      #if THREE_VRM_THREE_REVISION >= 157\n        getDirectionalLightInfo( directionalLight, directLight );\n      #else\n        getDirectionalLightInfo( directionalLight, geometry, directLight );\n      #endif\n\n      shadow = 1.0;\n      #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )\n      directionalLightShadow = directionalLightShadows[ i ];\n      // COMPAT: pre-r166\n      // r166 introduced shadowIntensity\n      #if THREE_VRM_THREE_REVISION >= 166\n        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;\n      #else\n        shadow = all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;\n      #endif\n      #endif\n\n      // COMPAT: pre-r156 uses a struct GeometricContext\n      #if THREE_VRM_THREE_REVISION >= 157\n        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, shadow, reflectedLight );\n      #else\n        RE_Direct( directLight, geometry, material, shadow, reflectedLight );\n      #endif\n\n    }\n    #pragma unroll_loop_end\n\n  #endif\n\n  // #if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )\n\n  //   RectAreaLight rectAreaLight;\n\n  //   #pragma unroll_loop_start\n  //   for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {\n\n  //     rectAreaLight = rectAreaLights[ i ];\n  //     RE_Direct_RectArea( rectAreaLight, geometry, material, reflectedLight );\n\n  //   }\n  //   #pragma unroll_loop_end\n\n  // #endif\n\n  #if defined( RE_IndirectDiffuse )\n\n    vec3 iblIrradiance = vec3( 0.0 );\n\n    vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );\n\n    // COMPAT: pre-r156 uses a struct GeometricContext\n    // COMPAT: pre-r156 doesn't have a define USE_LIGHT_PROBES\n    #if THREE_VRM_THREE_REVISION >= 157\n      #if defined( USE_LIGHT_PROBES )\n        irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );\n      #endif\n    #else\n      irradiance += getLightProbeIrradiance( lightProbe, geometry.normal );\n    #endif\n\n    #if ( NUM_HEMI_LIGHTS > 0 )\n\n      #pragma unroll_loop_start\n      for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {\n\n        // COMPAT: pre-r156 uses a struct GeometricContext\n        #if THREE_VRM_THREE_REVISION >= 157\n          irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );\n        #else\n          irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometry.normal );\n        #endif\n\n      }\n      #pragma unroll_loop_end\n\n    #endif\n\n  #endif\n\n  // #if defined( RE_IndirectSpecular )\n\n  //   vec3 radiance = vec3( 0.0 );\n  //   vec3 clearcoatRadiance = vec3( 0.0 );\n\n  // #endif\n\n  #include <lights_fragment_maps>\n  #include <lights_fragment_end>\n\n  // modulation\n  #include <aomap_fragment>\n\n  vec3 col = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;\n\n  #ifdef DEBUG_LITSHADERATE\n    gl_FragColor = vec4( col, diffuseColor.a );\n    postCorrection();\n    return;\n  #endif\n\n  // -- MToon: rim lighting -----------------------------------------\n  vec3 viewDir = normalize( vViewPosition );\n\n  #ifndef PHYSICALLY_CORRECT_LIGHTS\n    reflectedLight.directSpecular /= PI;\n  #endif\n  vec3 rimMix = mix( vec3( 1.0 ), reflectedLight.directSpecular, rimLightingMixFactor );\n\n  vec3 rim = parametricRimColorFactor * pow( saturate( 1.0 - dot( viewDir, normal ) + parametricRimLiftFactor ), parametricRimFresnelPowerFactor );\n\n  #ifdef USE_MATCAPTEXTURE\n    {\n      vec3 x = normalize( vec3( viewDir.z, 0.0, -viewDir.x ) );\n      vec3 y = cross( viewDir, x ); // guaranteed to be normalized\n      vec2 sphereUv = 0.5 + 0.5 * vec2( dot( x, normal ), -dot( y, normal ) );\n      sphereUv = ( matcapTextureUvTransform * vec3( sphereUv, 1 ) ).xy;\n      vec3 matcap = texture2D( matcapTexture, sphereUv ).rgb;\n      rim += matcapFactor * matcap;\n    }\n  #endif\n\n  #ifdef USE_RIMMULTIPLYTEXTURE\n    vec2 rimMultiplyTextureUv = ( rimMultiplyTextureUvTransform * vec3( uv, 1 ) ).xy;\n    rim *= texture2D( rimMultiplyTexture, rimMultiplyTextureUv ).rgb;\n  #endif\n\n  col += rimMix * rim;\n\n  // -- MToon: Emission --------------------------------------------------------\n  col += totalEmissiveRadiance;\n\n  // #include <envmap_fragment>\n\n  // -- Almost done! -----------------------------------------------------------\n  #if defined( OUTLINE )\n    col = outlineColorFactor.rgb * mix( vec3( 1.0 ), col, outlineLightingMixFactor );\n  #endif\n\n  #ifdef OPAQUE\n    diffuseColor.a = 1.0;\n  #endif\n\n  gl_FragColor = vec4( col, diffuseColor.a );\n  postCorrection();\n}\n";
var MToonMaterialDebugMode = {
  /**
   * Render normally.
   */
  None: "none",
  /**
   * Visualize normals of the surface.
   */
  Normal: "normal",
  /**
   * Visualize lit/shade of the surface.
   */
  LitShadeRate: "litShadeRate",
  /**
   * Visualize UV of the surface.
   */
  UV: "uv"
};
var MToonMaterialOutlineWidthMode = {
  None: "none",
  WorldCoordinates: "worldCoordinates",
  ScreenCoordinates: "screenCoordinates"
};
var encodingColorSpaceMap = {
  // eslint-disable-next-line @typescript-eslint/naming-convention
  3e3: "",
  // eslint-disable-next-line @typescript-eslint/naming-convention
  3001: "srgb"
};
function getTextureColorSpace(texture) {
  if (parseInt(THREE32.REVISION, 10) >= 152) {
    return texture.colorSpace;
  } else {
    return encodingColorSpaceMap[texture.encoding];
  }
}
var MToonMaterial = class extends THREE42.ShaderMaterial {
  constructor(parameters = {}) {
    var _a;
    super({ vertexShader: mtoon_default, fragmentShader: mtoon_default2 });
    this.uvAnimationScrollXSpeedFactor = 0;
    this.uvAnimationScrollYSpeedFactor = 0;
    this.uvAnimationRotationSpeedFactor = 0;
    this.fog = true;
    this.normalMapType = THREE42.TangentSpaceNormalMap;
    this._ignoreVertexColor = true;
    this._v0CompatShade = false;
    this._debugMode = MToonMaterialDebugMode.None;
    this._outlineWidthMode = MToonMaterialOutlineWidthMode.None;
    this._isOutline = false;
    if (parameters.transparentWithZWrite) {
      parameters.depthWrite = true;
    }
    delete parameters.transparentWithZWrite;
    parameters.fog = true;
    parameters.lights = true;
    parameters.clipping = true;
    this.uniforms = THREE42.UniformsUtils.merge([
      THREE42.UniformsLib.common,
      // map
      THREE42.UniformsLib.normalmap,
      // normalMap
      THREE42.UniformsLib.emissivemap,
      // emissiveMap
      THREE42.UniformsLib.fog,
      THREE42.UniformsLib.lights,
      {
        litFactor: { value: new THREE42.Color(1, 1, 1) },
        mapUvTransform: { value: new THREE42.Matrix3() },
        colorAlpha: { value: 1 },
        normalMapUvTransform: { value: new THREE42.Matrix3() },
        shadeColorFactor: { value: new THREE42.Color(0, 0, 0) },
        shadeMultiplyTexture: { value: null },
        shadeMultiplyTextureUvTransform: { value: new THREE42.Matrix3() },
        shadingShiftFactor: { value: 0 },
        shadingShiftTexture: { value: null },
        shadingShiftTextureUvTransform: { value: new THREE42.Matrix3() },
        shadingShiftTextureScale: { value: 1 },
        shadingToonyFactor: { value: 0.9 },
        giEqualizationFactor: { value: 0.9 },
        matcapFactor: { value: new THREE42.Color(1, 1, 1) },
        matcapTexture: { value: null },
        matcapTextureUvTransform: { value: new THREE42.Matrix3() },
        parametricRimColorFactor: { value: new THREE42.Color(0, 0, 0) },
        rimMultiplyTexture: { value: null },
        rimMultiplyTextureUvTransform: { value: new THREE42.Matrix3() },
        rimLightingMixFactor: { value: 1 },
        parametricRimFresnelPowerFactor: { value: 5 },
        parametricRimLiftFactor: { value: 0 },
        emissive: { value: new THREE42.Color(0, 0, 0) },
        emissiveIntensity: { value: 1 },
        emissiveMapUvTransform: { value: new THREE42.Matrix3() },
        outlineWidthMultiplyTexture: { value: null },
        outlineWidthMultiplyTextureUvTransform: { value: new THREE42.Matrix3() },
        outlineWidthFactor: { value: 0 },
        outlineColorFactor: { value: new THREE42.Color(0, 0, 0) },
        outlineLightingMixFactor: { value: 1 },
        uvAnimationMaskTexture: { value: null },
        uvAnimationMaskTextureUvTransform: { value: new THREE42.Matrix3() },
        uvAnimationScrollXOffset: { value: 0 },
        uvAnimationScrollYOffset: { value: 0 },
        uvAnimationRotationPhase: { value: 0 }
      },
      (_a = parameters.uniforms) != null ? _a : {}
    ]);
    this.setValues(parameters);
    this._uploadUniformsWorkaround();
    this.customProgramCacheKey = () => [
      ...Object.entries(this._generateDefines()).map(([token, macro]) => `${token}:${macro}`),
      this.matcapTexture ? `matcapTextureColorSpace:${getTextureColorSpace(this.matcapTexture)}` : "",
      this.shadeMultiplyTexture ? `shadeMultiplyTextureColorSpace:${getTextureColorSpace(this.shadeMultiplyTexture)}` : "",
      this.rimMultiplyTexture ? `rimMultiplyTextureColorSpace:${getTextureColorSpace(this.rimMultiplyTexture)}` : ""
    ].join(",");
    this.onBeforeCompile = (shader) => {
      const threeRevision = parseInt(THREE42.REVISION, 10);
      const defines = Object.entries(__spreadValues(__spreadValues({}, this._generateDefines()), this.defines)).filter(([token, macro]) => !!macro).map(([token, macro]) => `#define ${token} ${macro}`).join("\n") + "\n";
      shader.vertexShader = defines + shader.vertexShader;
      shader.fragmentShader = defines + shader.fragmentShader;
      if (threeRevision < 154) {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <colorspace_fragment>",
          "#include <encodings_fragment>"
        );
      }
    };
  }
  get color() {
    return this.uniforms.litFactor.value;
  }
  set color(value) {
    this.uniforms.litFactor.value = value;
  }
  get map() {
    return this.uniforms.map.value;
  }
  set map(value) {
    this.uniforms.map.value = value;
  }
  get normalMap() {
    return this.uniforms.normalMap.value;
  }
  set normalMap(value) {
    this.uniforms.normalMap.value = value;
  }
  get normalScale() {
    return this.uniforms.normalScale.value;
  }
  set normalScale(value) {
    this.uniforms.normalScale.value = value;
  }
  get emissive() {
    return this.uniforms.emissive.value;
  }
  set emissive(value) {
    this.uniforms.emissive.value = value;
  }
  get emissiveIntensity() {
    return this.uniforms.emissiveIntensity.value;
  }
  set emissiveIntensity(value) {
    this.uniforms.emissiveIntensity.value = value;
  }
  get emissiveMap() {
    return this.uniforms.emissiveMap.value;
  }
  set emissiveMap(value) {
    this.uniforms.emissiveMap.value = value;
  }
  get shadeColorFactor() {
    return this.uniforms.shadeColorFactor.value;
  }
  set shadeColorFactor(value) {
    this.uniforms.shadeColorFactor.value = value;
  }
  get shadeMultiplyTexture() {
    return this.uniforms.shadeMultiplyTexture.value;
  }
  set shadeMultiplyTexture(value) {
    this.uniforms.shadeMultiplyTexture.value = value;
  }
  get shadingShiftFactor() {
    return this.uniforms.shadingShiftFactor.value;
  }
  set shadingShiftFactor(value) {
    this.uniforms.shadingShiftFactor.value = value;
  }
  get shadingShiftTexture() {
    return this.uniforms.shadingShiftTexture.value;
  }
  set shadingShiftTexture(value) {
    this.uniforms.shadingShiftTexture.value = value;
  }
  get shadingShiftTextureScale() {
    return this.uniforms.shadingShiftTextureScale.value;
  }
  set shadingShiftTextureScale(value) {
    this.uniforms.shadingShiftTextureScale.value = value;
  }
  get shadingToonyFactor() {
    return this.uniforms.shadingToonyFactor.value;
  }
  set shadingToonyFactor(value) {
    this.uniforms.shadingToonyFactor.value = value;
  }
  get giEqualizationFactor() {
    return this.uniforms.giEqualizationFactor.value;
  }
  set giEqualizationFactor(value) {
    this.uniforms.giEqualizationFactor.value = value;
  }
  get matcapFactor() {
    return this.uniforms.matcapFactor.value;
  }
  set matcapFactor(value) {
    this.uniforms.matcapFactor.value = value;
  }
  get matcapTexture() {
    return this.uniforms.matcapTexture.value;
  }
  set matcapTexture(value) {
    this.uniforms.matcapTexture.value = value;
  }
  get parametricRimColorFactor() {
    return this.uniforms.parametricRimColorFactor.value;
  }
  set parametricRimColorFactor(value) {
    this.uniforms.parametricRimColorFactor.value = value;
  }
  get rimMultiplyTexture() {
    return this.uniforms.rimMultiplyTexture.value;
  }
  set rimMultiplyTexture(value) {
    this.uniforms.rimMultiplyTexture.value = value;
  }
  get rimLightingMixFactor() {
    return this.uniforms.rimLightingMixFactor.value;
  }
  set rimLightingMixFactor(value) {
    this.uniforms.rimLightingMixFactor.value = value;
  }
  get parametricRimFresnelPowerFactor() {
    return this.uniforms.parametricRimFresnelPowerFactor.value;
  }
  set parametricRimFresnelPowerFactor(value) {
    this.uniforms.parametricRimFresnelPowerFactor.value = value;
  }
  get parametricRimLiftFactor() {
    return this.uniforms.parametricRimLiftFactor.value;
  }
  set parametricRimLiftFactor(value) {
    this.uniforms.parametricRimLiftFactor.value = value;
  }
  get outlineWidthMultiplyTexture() {
    return this.uniforms.outlineWidthMultiplyTexture.value;
  }
  set outlineWidthMultiplyTexture(value) {
    this.uniforms.outlineWidthMultiplyTexture.value = value;
  }
  get outlineWidthFactor() {
    return this.uniforms.outlineWidthFactor.value;
  }
  set outlineWidthFactor(value) {
    this.uniforms.outlineWidthFactor.value = value;
  }
  get outlineColorFactor() {
    return this.uniforms.outlineColorFactor.value;
  }
  set outlineColorFactor(value) {
    this.uniforms.outlineColorFactor.value = value;
  }
  get outlineLightingMixFactor() {
    return this.uniforms.outlineLightingMixFactor.value;
  }
  set outlineLightingMixFactor(value) {
    this.uniforms.outlineLightingMixFactor.value = value;
  }
  get uvAnimationMaskTexture() {
    return this.uniforms.uvAnimationMaskTexture.value;
  }
  set uvAnimationMaskTexture(value) {
    this.uniforms.uvAnimationMaskTexture.value = value;
  }
  get uvAnimationScrollXOffset() {
    return this.uniforms.uvAnimationScrollXOffset.value;
  }
  set uvAnimationScrollXOffset(value) {
    this.uniforms.uvAnimationScrollXOffset.value = value;
  }
  get uvAnimationScrollYOffset() {
    return this.uniforms.uvAnimationScrollYOffset.value;
  }
  set uvAnimationScrollYOffset(value) {
    this.uniforms.uvAnimationScrollYOffset.value = value;
  }
  get uvAnimationRotationPhase() {
    return this.uniforms.uvAnimationRotationPhase.value;
  }
  set uvAnimationRotationPhase(value) {
    this.uniforms.uvAnimationRotationPhase.value = value;
  }
  /**
   * When this is `true`, vertex colors will be ignored.
   * `true` by default.
   */
  get ignoreVertexColor() {
    return this._ignoreVertexColor;
  }
  set ignoreVertexColor(value) {
    this._ignoreVertexColor = value;
    this.needsUpdate = true;
  }
  /**
   * There is a line of the shader called "comment out if you want to PBR absolutely" in VRM0.0 MToon.
   * When this is true, the material enables the line to make it compatible with the legacy rendering of VRM.
   * Usually not recommended to turn this on.
   * `false` by default.
   */
  get v0CompatShade() {
    return this._v0CompatShade;
  }
  /**
   * There is a line of the shader called "comment out if you want to PBR absolutely" in VRM0.0 MToon.
   * When this is true, the material enables the line to make it compatible with the legacy rendering of VRM.
   * Usually not recommended to turn this on.
   * `false` by default.
   */
  set v0CompatShade(v) {
    this._v0CompatShade = v;
    this.needsUpdate = true;
  }
  /**
   * Debug mode for the material.
   * You can visualize several components for diagnosis using debug mode.
   *
   * See: {@link MToonMaterialDebugMode}
   */
  get debugMode() {
    return this._debugMode;
  }
  /**
   * Debug mode for the material.
   * You can visualize several components for diagnosis using debug mode.
   *
   * See: {@link MToonMaterialDebugMode}
   */
  set debugMode(m) {
    this._debugMode = m;
    this.needsUpdate = true;
  }
  get outlineWidthMode() {
    return this._outlineWidthMode;
  }
  set outlineWidthMode(m) {
    this._outlineWidthMode = m;
    this.needsUpdate = true;
  }
  get isOutline() {
    return this._isOutline;
  }
  set isOutline(b) {
    this._isOutline = b;
    this.needsUpdate = true;
  }
  /**
   * Readonly boolean that indicates this is a {@link MToonMaterial}.
   */
  get isMToonMaterial() {
    return true;
  }
  /**
   * Update this material.
   *
   * @param delta deltaTime since last update
   */
  update(delta) {
    this._uploadUniformsWorkaround();
    this._updateUVAnimation(delta);
  }
  copy(source) {
    super.copy(source);
    this.map = source.map;
    this.normalMap = source.normalMap;
    this.emissiveMap = source.emissiveMap;
    this.shadeMultiplyTexture = source.shadeMultiplyTexture;
    this.shadingShiftTexture = source.shadingShiftTexture;
    this.matcapTexture = source.matcapTexture;
    this.rimMultiplyTexture = source.rimMultiplyTexture;
    this.outlineWidthMultiplyTexture = source.outlineWidthMultiplyTexture;
    this.uvAnimationMaskTexture = source.uvAnimationMaskTexture;
    this.normalMapType = source.normalMapType;
    this.uvAnimationScrollXSpeedFactor = source.uvAnimationScrollXSpeedFactor;
    this.uvAnimationScrollYSpeedFactor = source.uvAnimationScrollYSpeedFactor;
    this.uvAnimationRotationSpeedFactor = source.uvAnimationRotationSpeedFactor;
    this.ignoreVertexColor = source.ignoreVertexColor;
    this.v0CompatShade = source.v0CompatShade;
    this.debugMode = source.debugMode;
    this.outlineWidthMode = source.outlineWidthMode;
    this.isOutline = source.isOutline;
    this.needsUpdate = true;
    return this;
  }
  /**
   * Update UV animation state.
   * Intended to be called via {@link update}.
   * @param delta deltaTime
   */
  _updateUVAnimation(delta) {
    this.uniforms.uvAnimationScrollXOffset.value += delta * this.uvAnimationScrollXSpeedFactor;
    this.uniforms.uvAnimationScrollYOffset.value += delta * this.uvAnimationScrollYSpeedFactor;
    this.uniforms.uvAnimationRotationPhase.value += delta * this.uvAnimationRotationSpeedFactor;
    this.uniforms.alphaTest.value = this.alphaTest;
    this.uniformsNeedUpdate = true;
  }
  /**
   * Upload uniforms that need to upload but doesn't automatically because of reasons.
   * Intended to be called via {@link constructor} and {@link update}.
   */
  _uploadUniformsWorkaround() {
    this.uniforms.opacity.value = this.opacity;
    this._updateTextureMatrix(this.uniforms.map, this.uniforms.mapUvTransform);
    this._updateTextureMatrix(this.uniforms.normalMap, this.uniforms.normalMapUvTransform);
    this._updateTextureMatrix(this.uniforms.emissiveMap, this.uniforms.emissiveMapUvTransform);
    this._updateTextureMatrix(this.uniforms.shadeMultiplyTexture, this.uniforms.shadeMultiplyTextureUvTransform);
    this._updateTextureMatrix(this.uniforms.shadingShiftTexture, this.uniforms.shadingShiftTextureUvTransform);
    this._updateTextureMatrix(this.uniforms.matcapTexture, this.uniforms.matcapTextureUvTransform);
    this._updateTextureMatrix(this.uniforms.rimMultiplyTexture, this.uniforms.rimMultiplyTextureUvTransform);
    this._updateTextureMatrix(
      this.uniforms.outlineWidthMultiplyTexture,
      this.uniforms.outlineWidthMultiplyTextureUvTransform
    );
    this._updateTextureMatrix(this.uniforms.uvAnimationMaskTexture, this.uniforms.uvAnimationMaskTextureUvTransform);
    this.uniformsNeedUpdate = true;
  }
  /**
   * Returns a map object of preprocessor token and macro of the shader program.
   */
  _generateDefines() {
    const threeRevision = parseInt(THREE42.REVISION, 10);
    const useUvInVert = this.outlineWidthMultiplyTexture !== null;
    const useUvInFrag = this.map !== null || this.normalMap !== null || this.emissiveMap !== null || this.shadeMultiplyTexture !== null || this.shadingShiftTexture !== null || this.rimMultiplyTexture !== null || this.uvAnimationMaskTexture !== null;
    return {
      // Temporary compat against shader change @ Three.js r126
      // See: #21205, #21307, #21299
      THREE_VRM_THREE_REVISION: threeRevision,
      OUTLINE: this._isOutline,
      MTOON_USE_UV: useUvInVert || useUvInFrag,
      // we can't use `USE_UV` , it will be redefined in WebGLProgram.js
      MTOON_UVS_VERTEX_ONLY: useUvInVert && !useUvInFrag,
      V0_COMPAT_SHADE: this._v0CompatShade,
      USE_SHADEMULTIPLYTEXTURE: this.shadeMultiplyTexture !== null,
      USE_SHADINGSHIFTTEXTURE: this.shadingShiftTexture !== null,
      USE_MATCAPTEXTURE: this.matcapTexture !== null,
      USE_RIMMULTIPLYTEXTURE: this.rimMultiplyTexture !== null,
      USE_OUTLINEWIDTHMULTIPLYTEXTURE: this._isOutline && this.outlineWidthMultiplyTexture !== null,
      USE_UVANIMATIONMASKTEXTURE: this.uvAnimationMaskTexture !== null,
      IGNORE_VERTEX_COLOR: this._ignoreVertexColor === true,
      DEBUG_NORMAL: this._debugMode === "normal",
      DEBUG_LITSHADERATE: this._debugMode === "litShadeRate",
      DEBUG_UV: this._debugMode === "uv",
      OUTLINE_WIDTH_SCREEN: this._isOutline && this._outlineWidthMode === MToonMaterialOutlineWidthMode.ScreenCoordinates
    };
  }
  _updateTextureMatrix(src, dst) {
    if (src.value) {
      if (src.value.matrixAutoUpdate) {
        src.value.updateMatrix();
      }
      dst.value.copy(src.value.matrix);
    }
  }
};
var POSSIBLE_SPEC_VERSIONS6 = /* @__PURE__ */ new Set(["1.0", "1.0-beta"]);
var vrmBindingMToonMaterialLoaderPlugin = class vrmClassMToonMaterialLoaderPlugin2 {
  get name() {
    return vrmClassMToonMaterialLoaderPlugin2.EXTENSION_NAME;
  }
  constructor(parser, options = {}) {
    var _a, _b, _c, _d;
    this.parser = parser;
    this.materialType = (_a = options.materialType) != null ? _a : MToonMaterial;
    this.renderOrderOffset = (_b = options.renderOrderOffset) != null ? _b : 0;
    this.v0CompatShade = (_c = options.v0CompatShade) != null ? _c : false;
    this.debugMode = (_d = options.debugMode) != null ? _d : "none";
    this._mToonMaterialSet = /* @__PURE__ */ new Set();
  }
  beforeRoot() {
    return __async3(this, null, function* () {
      this._removeUnlitExtensionIfMToonExists();
    });
  }
  afterRoot(gltf) {
    return __async3(this, null, function* () {
      gltf.userData.vrmMToonMaterials = Array.from(this._mToonMaterialSet);
    });
  }
  getMaterialType(materialIndex) {
    const v1Extension = this._getMToonExtension(materialIndex);
    if (v1Extension) {
      return this.materialType;
    }
    return null;
  }
  extendMaterialParams(materialIndex, materialParams) {
    const extension = this._getMToonExtension(materialIndex);
    if (extension) {
      return this._extendMaterialParams(extension, materialParams);
    }
    return null;
  }
  loadMesh(meshIndex) {
    return __async3(this, null, function* () {
      var _a;
      const parser = this.parser;
      const json = parser.json;
      const meshDef = (_a = json.meshes) == null ? void 0 : _a[meshIndex];
      if (meshDef == null) {
        throw new Error(
          `MToonMaterialLoaderPlugin: Attempt to use meshes[${meshIndex}] of glTF but the mesh doesn't exist`
        );
      }
      const primitivesDef = meshDef.primitives;
      const meshOrGroup = yield parser.loadMesh(meshIndex);
      if (primitivesDef.length === 1) {
        const mesh = meshOrGroup;
        const materialIndex = primitivesDef[0].material;
        if (materialIndex != null) {
          this._setupPrimitive(mesh, materialIndex);
        }
      } else {
        const group = meshOrGroup;
        for (let i = 0; i < primitivesDef.length; i++) {
          const mesh = group.children[i];
          const materialIndex = primitivesDef[i].material;
          if (materialIndex != null) {
            this._setupPrimitive(mesh, materialIndex);
          }
        }
      }
      return meshOrGroup;
    });
  }
  /**
   * Delete use of `KHR_materials_unlit` from its `materials` if the material is using MToon.
   *
   * Since GLTFLoader have so many hardcoded procedure related to `KHR_materials_unlit`
   * we have to delete the extension before we start to parse the glTF.
   */
  _removeUnlitExtensionIfMToonExists() {
    const parser = this.parser;
    const json = parser.json;
    const materialDefs = json.materials;
    materialDefs == null ? void 0 : materialDefs.map((materialDef, iMaterial) => {
      var _a;
      const extension = this._getMToonExtension(iMaterial);
      if (extension && ((_a = materialDef.extensions) == null ? void 0 : _a["KHR_materials_unlit"])) {
        delete materialDef.extensions["KHR_materials_unlit"];
      }
    });
  }
  _getMToonExtension(materialIndex) {
    var _a, _b;
    const parser = this.parser;
    const json = parser.json;
    const materialDef = (_a = json.materials) == null ? void 0 : _a[materialIndex];
    if (materialDef == null) {
      console.warn(
        `MToonMaterialLoaderPlugin: Attempt to use materials[${materialIndex}] of glTF but the material doesn't exist`
      );
      return void 0;
    }
    const extension = (_b = materialDef.extensions) == null ? void 0 : _b[vrmClassMToonMaterialLoaderPlugin2.EXTENSION_NAME];
    if (extension == null) {
      return void 0;
    }
    const specVersion = extension.specVersion;
    if (!POSSIBLE_SPEC_VERSIONS6.has(specVersion)) {
      console.warn(
        `MToonMaterialLoaderPlugin: Unknown ${vrmClassMToonMaterialLoaderPlugin2.EXTENSION_NAME} specVersion "${specVersion}"`
      );
      return void 0;
    }
    return extension;
  }
  _extendMaterialParams(extension, materialParams) {
    return __async3(this, null, function* () {
      var _a;
      delete materialParams.metalness;
      delete materialParams.roughness;
      const assignHelper = new GLTFMToonMaterialParamsAssignHelper(this.parser, materialParams);
      assignHelper.assignPrimitive("transparentWithZWrite", extension.transparentWithZWrite);
      assignHelper.assignColor("shadeColorFactor", extension.shadeColorFactor);
      assignHelper.assignTexture("shadeMultiplyTexture", extension.shadeMultiplyTexture, true);
      assignHelper.assignPrimitive("shadingShiftFactor", extension.shadingShiftFactor);
      assignHelper.assignTexture("shadingShiftTexture", extension.shadingShiftTexture, true);
      assignHelper.assignPrimitive("shadingShiftTextureScale", (_a = extension.shadingShiftTexture) == null ? void 0 : _a.scale);
      assignHelper.assignPrimitive("shadingToonyFactor", extension.shadingToonyFactor);
      assignHelper.assignPrimitive("giEqualizationFactor", extension.giEqualizationFactor);
      assignHelper.assignColor("matcapFactor", extension.matcapFactor);
      assignHelper.assignTexture("matcapTexture", extension.matcapTexture, true);
      assignHelper.assignColor("parametricRimColorFactor", extension.parametricRimColorFactor);
      assignHelper.assignTexture("rimMultiplyTexture", extension.rimMultiplyTexture, true);
      assignHelper.assignPrimitive("rimLightingMixFactor", extension.rimLightingMixFactor);
      assignHelper.assignPrimitive("parametricRimFresnelPowerFactor", extension.parametricRimFresnelPowerFactor);
      assignHelper.assignPrimitive("parametricRimLiftFactor", extension.parametricRimLiftFactor);
      assignHelper.assignPrimitive("outlineWidthMode", extension.outlineWidthMode);
      assignHelper.assignPrimitive("outlineWidthFactor", extension.outlineWidthFactor);
      assignHelper.assignTexture("outlineWidthMultiplyTexture", extension.outlineWidthMultiplyTexture, false);
      assignHelper.assignColor("outlineColorFactor", extension.outlineColorFactor);
      assignHelper.assignPrimitive("outlineLightingMixFactor", extension.outlineLightingMixFactor);
      assignHelper.assignTexture("uvAnimationMaskTexture", extension.uvAnimationMaskTexture, false);
      assignHelper.assignPrimitive("uvAnimationScrollXSpeedFactor", extension.uvAnimationScrollXSpeedFactor);
      assignHelper.assignPrimitive("uvAnimationScrollYSpeedFactor", extension.uvAnimationScrollYSpeedFactor);
      assignHelper.assignPrimitive("uvAnimationRotationSpeedFactor", extension.uvAnimationRotationSpeedFactor);
      assignHelper.assignPrimitive("v0CompatShade", this.v0CompatShade);
      assignHelper.assignPrimitive("debugMode", this.debugMode);
      yield assignHelper.pending;
    });
  }
  /**
   * This will do two processes that is required to render MToon properly.
   *
   * - Set render order
   * - Generate outline
   *
   * @param mesh A target GLTF primitive
   * @param materialIndex The material index of the primitive
   */
  _setupPrimitive(mesh, materialIndex) {
    const extension = this._getMToonExtension(materialIndex);
    if (extension) {
      const renderOrder = this._parseRenderOrder(extension);
      mesh.renderOrder = renderOrder + this.renderOrderOffset;
      this._generateOutline(mesh);
      this._addToMaterialSet(mesh);
      return;
    }
  }
  /**
   * Check whether the material should generate outline or not.
   * @param surfaceMaterial The material to check
   * @returns True if the material should generate outline
   */
  _shouldGenerateOutline(surfaceMaterial) {
    return typeof surfaceMaterial.outlineWidthMode === "string" && surfaceMaterial.outlineWidthMode !== "none" && typeof surfaceMaterial.outlineWidthFactor === "number" && surfaceMaterial.outlineWidthFactor > 0;
  }
  /**
   * Generate outline for the given mesh, if it needs.
   *
   * @param mesh The target mesh
   */
  _generateOutline(mesh) {
    const surfaceMaterial = mesh.material;
    if (!(surfaceMaterial instanceof THREE52.Material)) {
      return;
    }
    if (!this._shouldGenerateOutline(surfaceMaterial)) {
      return;
    }
    mesh.material = [surfaceMaterial];
    const outlineMaterial = surfaceMaterial.clone();
    outlineMaterial.name += " (Outline)";
    outlineMaterial.isOutline = true;
    outlineMaterial.side = THREE52.BackSide;
    mesh.material.push(outlineMaterial);
    const geometry = mesh.geometry;
    const primitiveVertices = geometry.index ? geometry.index.count : geometry.attributes.position.count / 3;
    geometry.addGroup(0, primitiveVertices, 0);
    geometry.addGroup(0, primitiveVertices, 1);
  }
  _addToMaterialSet(mesh) {
    const materialOrMaterials = mesh.material;
    const materialSet = /* @__PURE__ */ new Set();
    if (Array.isArray(materialOrMaterials)) {
      materialOrMaterials.forEach((material) => materialSet.add(material));
    } else {
      materialSet.add(materialOrMaterials);
    }
    for (const material of materialSet) {
      this._mToonMaterialSet.add(material);
    }
  }
  _parseRenderOrder(extension) {
    var _a;
    const enabledZWrite = extension.transparentWithZWrite;
    return (enabledZWrite ? 0 : 19) + ((_a = extension.renderQueueOffsetNumber) != null ? _a : 0);
  }
};
Object.defineProperty(vrmBindingMToonMaterialLoaderPlugin, "name", { value: "_MToonMaterialLoaderPlugin2", configurable: true });
vrmBindingMToonMaterialLoaderPlugin.EXTENSION_NAME = "VRMC_materials_mtoon";
var MToonMaterialLoaderPlugin = vrmBindingMToonMaterialLoaderPlugin;

// ../three-vrm-materials-hdr-emissive-multiplier/lib/three-vrm-materials-hdr-emissive-multiplier.module.js
var __async4 = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};
var vrmBindingVRMMaterialsHDREmissiveMultiplierLoaderPlugin = class vrmClassVRMMaterialsHDREmissiveMultiplierLoaderPlugin2 {
  get name() {
    return vrmClassVRMMaterialsHDREmissiveMultiplierLoaderPlugin2.EXTENSION_NAME;
  }
  constructor(parser) {
    this.parser = parser;
  }
  extendMaterialParams(materialIndex, materialParams) {
    return __async4(this, null, function* () {
      const extension = this._getHDREmissiveMultiplierExtension(materialIndex);
      if (extension == null) {
        return;
      }
      console.warn(
        "VRMMaterialsHDREmissiveMultiplierLoaderPlugin: `VRMC_materials_hdr_emissiveMultiplier` is archived. Use `KHR_materials_emissive_strength` instead."
      );
      const emissiveMultiplier = extension.emissiveMultiplier;
      materialParams.emissiveIntensity = emissiveMultiplier;
    });
  }
  _getHDREmissiveMultiplierExtension(materialIndex) {
    var _a, _b;
    const parser = this.parser;
    const json = parser.json;
    const materialDef = (_a = json.materials) == null ? void 0 : _a[materialIndex];
    if (materialDef == null) {
      console.warn(
        `VRMMaterialsHDREmissiveMultiplierLoaderPlugin: Attempt to use materials[${materialIndex}] of glTF but the material doesn't exist`
      );
      return void 0;
    }
    const extension = (_b = materialDef.extensions) == null ? void 0 : _b[vrmClassVRMMaterialsHDREmissiveMultiplierLoaderPlugin2.EXTENSION_NAME];
    if (extension == null) {
      return void 0;
    }
    return extension;
  }
};
Object.defineProperty(vrmBindingVRMMaterialsHDREmissiveMultiplierLoaderPlugin, "name", { value: "_VRMMaterialsHDREmissiveMultiplierLoaderPlugin2", configurable: true });
vrmBindingVRMMaterialsHDREmissiveMultiplierLoaderPlugin.EXTENSION_NAME = "VRMC_materials_hdr_emissiveMultiplier";
var VRMMaterialsHDREmissiveMultiplierLoaderPlugin = vrmBindingVRMMaterialsHDREmissiveMultiplierLoaderPlugin;

// ../three-vrm-materials-v0compat/lib/three-vrm-materials-v0compat.module.js
const THREE18 = await importShared('three');

var __defProp2 = Object.defineProperty;
var __defProps = Object.defineProperties;
var vrmOwnPropertyDescriptors = Object.getOwnPropertyDescriptors;
var vrmOwnPropertySymbols2 = Object.getOwnPropertySymbols;
var vrmHasOwnProperty2 = Object.prototype.hasOwnProperty;
var __propIsEnum2 = Object.prototype.propertyIsEnumerable;
var vrmDefineEnumerableProperty2 = (obj, key, value) => key in obj ? __defProp2(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues2 = (a, b) => {
  for (var prop in b || (b = {}))
    if (vrmHasOwnProperty2.call(b, prop))
      vrmDefineEnumerableProperty2(a, prop, b[prop]);
  if (vrmOwnPropertySymbols2)
    for (var prop of vrmOwnPropertySymbols2(b)) {
      if (__propIsEnum2.call(b, prop))
        vrmDefineEnumerableProperty2(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, vrmOwnPropertyDescriptors(b));
var __async5 = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};
function gammaEOTF(e) {
  return Math.pow(e, 2.2);
}
var VRMMaterialsV0CompatPlugin = class {
  get name() {
    return "VRMMaterialsV0CompatPlugin";
  }
  constructor(parser) {
    var _a;
    this.parser = parser;
    this._renderQueueMapTransparent = /* @__PURE__ */ new Map();
    this._renderQueueMapTransparentZWrite = /* @__PURE__ */ new Map();
    const json = this.parser.json;
    json.extensionsUsed = (_a = json.extensionsUsed) != null ? _a : [];
    if (json.extensionsUsed.indexOf("KHR_texture_transform") === -1) {
      json.extensionsUsed.push("KHR_texture_transform");
    }
  }
  beforeRoot() {
    return __async5(this, null, function* () {
      var _a;
      const json = this.parser.json;
      const v0VRMExtension = (_a = json.extensions) == null ? void 0 : _a["VRM"];
      const v0MaterialProperties = v0VRMExtension == null ? void 0 : v0VRMExtension.materialProperties;
      if (!v0MaterialProperties) {
        return;
      }
      this._populateRenderQueueMap(v0MaterialProperties);
      v0MaterialProperties.forEach((materialProperties, materialIndex) => {
        var _a2, _b;
        const materialDef = (_a2 = json.materials) == null ? void 0 : _a2[materialIndex];
        if (materialDef == null) {
          console.warn(
            `VRMMaterialsV0CompatPlugin: Attempt to use materials[${materialIndex}] of glTF but the material doesn't exist`
          );
          return;
        }
        if (materialProperties.shader === "VRM/MToon") {
          const material = this._parseV0MToonProperties(materialProperties, materialDef);
          json.materials[materialIndex] = material;
        } else if ((_b = materialProperties.shader) == null ? void 0 : _b.startsWith("VRM/Unlit")) {
          const material = this._parseV0UnlitProperties(materialProperties, materialDef);
          json.materials[materialIndex] = material;
        } else if (materialProperties.shader === "VRM_USE_GLTFSHADER") ; else {
          console.warn(`VRMMaterialsV0CompatPlugin: Unknown shader: ${materialProperties.shader}`);
        }
      });
    });
  }
  _parseV0MToonProperties(materialProperties, schemaMaterial) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B, _C, _D, _E, _F, _G, _H, _I, _J, _K, _L, _M, _N, _O, _P, _Q, _R, _S, _T, _U, _V, _W, _X, _Y, _Z, __, _$, _aa;
    const isTransparent = (_b = (_a = materialProperties.keywordMap) == null ? void 0 : _a["_ALPHABLEND_ON"]) != null ? _b : false;
    const enabledZWrite = ((_c = materialProperties.floatProperties) == null ? void 0 : _c["_ZWrite"]) === 1;
    const transparentWithZWrite = enabledZWrite && isTransparent;
    const renderQueueOffsetNumber = this._v0ParseRenderQueue(materialProperties);
    const isCutoff = (_e = (_d = materialProperties.keywordMap) == null ? void 0 : _d["_ALPHATEST_ON"]) != null ? _e : false;
    const alphaMode = isTransparent ? "BLEND" : isCutoff ? "MASK" : "OPAQUE";
    const alphaCutoff = isCutoff ? (_g = (_f = materialProperties.floatProperties) == null ? void 0 : _f["_Cutoff"]) != null ? _g : 0.5 : void 0;
    const cullMode = (_i = (_h = materialProperties.floatProperties) == null ? void 0 : _h["_CullMode"]) != null ? _i : 2;
    const doubleSided = cullMode === 0;
    const textureTransformExt = this._portTextureTransform(materialProperties);
    const baseColorFactor = ((_k = (_j = materialProperties.vectorProperties) == null ? void 0 : _j["_Color"]) != null ? _k : [1, 1, 1, 1]).map(
      (v, i) => i === 3 ? v : gammaEOTF(v)
      // alpha channel is stored in linear
    );
    const baseColorTextureIndex = (_l = materialProperties.textureProperties) == null ? void 0 : _l["_MainTex"];
    const baseColorTexture = baseColorTextureIndex != null ? {
      index: baseColorTextureIndex,
      extensions: __spreadValues2({}, textureTransformExt)
    } : void 0;
    const normalTextureScale = (_n = (_m = materialProperties.floatProperties) == null ? void 0 : _m["_BumpScale"]) != null ? _n : 1;
    const normalTextureIndex = (_o = materialProperties.textureProperties) == null ? void 0 : _o["_BumpMap"];
    const normalTexture = normalTextureIndex != null ? {
      index: normalTextureIndex,
      scale: normalTextureScale,
      extensions: __spreadValues2({}, textureTransformExt)
    } : void 0;
    const emissiveFactor = ((_q = (_p = materialProperties.vectorProperties) == null ? void 0 : _p["_EmissionColor"]) != null ? _q : [0, 0, 0, 1]).map(
      gammaEOTF
    );
    const emissiveTextureIndex = (_r = materialProperties.textureProperties) == null ? void 0 : _r["_EmissionMap"];
    const emissiveTexture = emissiveTextureIndex != null ? {
      index: emissiveTextureIndex,
      extensions: __spreadValues2({}, textureTransformExt)
    } : void 0;
    const shadeColorFactor = ((_t = (_s = materialProperties.vectorProperties) == null ? void 0 : _s["_ShadeColor"]) != null ? _t : [0.97, 0.81, 0.86, 1]).map(
      gammaEOTF
    );
    const shadeMultiplyTextureIndex = (_u = materialProperties.textureProperties) == null ? void 0 : _u["_ShadeTexture"];
    const shadeMultiplyTexture = shadeMultiplyTextureIndex != null ? {
      index: shadeMultiplyTextureIndex,
      extensions: __spreadValues2({}, textureTransformExt)
    } : void 0;
    let shadingShiftFactor = (_w = (_v = materialProperties.floatProperties) == null ? void 0 : _v["_ShadeShift"]) != null ? _w : 0;
    let shadingToonyFactor = (_y = (_x = materialProperties.floatProperties) == null ? void 0 : _x["_ShadeToony"]) != null ? _y : 0.9;
    shadingToonyFactor = THREE18.MathUtils.lerp(shadingToonyFactor, 1, 0.5 + 0.5 * shadingShiftFactor);
    shadingShiftFactor = -shadingShiftFactor - (1 - shadingToonyFactor);
    const giIntensityFactor = (_A = (_z = materialProperties.floatProperties) == null ? void 0 : _z["_IndirectLightIntensity"]) != null ? _A : 0.1;
    const giEqualizationFactor = giIntensityFactor ? 1 - giIntensityFactor : void 0;
    const matcapTextureIndex = (_B = materialProperties.textureProperties) == null ? void 0 : _B["_SphereAdd"];
    const matcapFactor = matcapTextureIndex != null ? [1, 1, 1] : void 0;
    const matcapTexture = matcapTextureIndex != null ? {
      index: matcapTextureIndex
    } : void 0;
    const rimLightingMixFactor = (_D = (_C = materialProperties.floatProperties) == null ? void 0 : _C["_RimLightingMix"]) != null ? _D : 0;
    const rimMultiplyTextureIndex = (_E = materialProperties.textureProperties) == null ? void 0 : _E["_RimTexture"];
    const rimMultiplyTexture = rimMultiplyTextureIndex != null ? {
      index: rimMultiplyTextureIndex,
      extensions: __spreadValues2({}, textureTransformExt)
    } : void 0;
    const parametricRimColorFactor = ((_G = (_F = materialProperties.vectorProperties) == null ? void 0 : _F["_RimColor"]) != null ? _G : [0, 0, 0, 1]).map(
      gammaEOTF
    );
    const parametricRimFresnelPowerFactor = (_I = (_H = materialProperties.floatProperties) == null ? void 0 : _H["_RimFresnelPower"]) != null ? _I : 1;
    const parametricRimLiftFactor = (_K = (_J = materialProperties.floatProperties) == null ? void 0 : _J["_RimLift"]) != null ? _K : 0;
    const outlineWidthMode = ["none", "worldCoordinates", "screenCoordinates"][(_M = (_L = materialProperties.floatProperties) == null ? void 0 : _L["_OutlineWidthMode"]) != null ? _M : 0];
    let outlineWidthFactor = (_O = (_N = materialProperties.floatProperties) == null ? void 0 : _N["_OutlineWidth"]) != null ? _O : 0;
    outlineWidthFactor = 0.01 * outlineWidthFactor;
    const outlineWidthMultiplyTextureIndex = (_P = materialProperties.textureProperties) == null ? void 0 : _P["_OutlineWidthTexture"];
    const outlineWidthMultiplyTexture = outlineWidthMultiplyTextureIndex != null ? {
      index: outlineWidthMultiplyTextureIndex,
      extensions: __spreadValues2({}, textureTransformExt)
    } : void 0;
    const outlineColorFactor = ((_R = (_Q = materialProperties.vectorProperties) == null ? void 0 : _Q["_OutlineColor"]) != null ? _R : [0, 0, 0]).map(
      gammaEOTF
    );
    const outlineColorMode = (_T = (_S = materialProperties.floatProperties) == null ? void 0 : _S["_OutlineColorMode"]) != null ? _T : 0;
    const outlineLightingMixFactor = outlineColorMode === 1 ? (_V = (_U = materialProperties.floatProperties) == null ? void 0 : _U["_OutlineLightingMix"]) != null ? _V : 1 : 0;
    const uvAnimationMaskTextureIndex = (_W = materialProperties.textureProperties) == null ? void 0 : _W["_UvAnimMaskTexture"];
    const uvAnimationMaskTexture = uvAnimationMaskTextureIndex != null ? {
      index: uvAnimationMaskTextureIndex,
      extensions: __spreadValues2({}, textureTransformExt)
    } : void 0;
    const uvAnimationScrollXSpeedFactor = (_Y = (_X = materialProperties.floatProperties) == null ? void 0 : _X["_UvAnimScrollX"]) != null ? _Y : 0;
    let uvAnimationScrollYSpeedFactor = (__ = (_Z = materialProperties.floatProperties) == null ? void 0 : _Z["_UvAnimScrollY"]) != null ? __ : 0;
    if (uvAnimationScrollYSpeedFactor != null) {
      uvAnimationScrollYSpeedFactor = -uvAnimationScrollYSpeedFactor;
    }
    const uvAnimationRotationSpeedFactor = (_aa = (_$ = materialProperties.floatProperties) == null ? void 0 : _$["_UvAnimRotation"]) != null ? _aa : 0;
    const mtoonExtension = {
      specVersion: "1.0",
      transparentWithZWrite,
      renderQueueOffsetNumber,
      shadeColorFactor,
      shadeMultiplyTexture,
      shadingShiftFactor,
      shadingToonyFactor,
      giEqualizationFactor,
      matcapFactor,
      matcapTexture,
      rimLightingMixFactor,
      rimMultiplyTexture,
      parametricRimColorFactor,
      parametricRimFresnelPowerFactor,
      parametricRimLiftFactor,
      outlineWidthMode,
      outlineWidthFactor,
      outlineWidthMultiplyTexture,
      outlineColorFactor,
      outlineLightingMixFactor,
      uvAnimationMaskTexture,
      uvAnimationScrollXSpeedFactor,
      uvAnimationScrollYSpeedFactor,
      uvAnimationRotationSpeedFactor
    };
    return __spreadProps(__spreadValues2({}, schemaMaterial), {
      pbrMetallicRoughness: {
        baseColorFactor,
        baseColorTexture
      },
      normalTexture,
      emissiveTexture,
      emissiveFactor,
      alphaMode,
      alphaCutoff,
      doubleSided,
      extensions: {
        // eslint-disable-next-line @typescript-eslint/naming-convention
        VRMC_materials_mtoon: mtoonExtension
      }
    });
  }
  _parseV0UnlitProperties(materialProperties, schemaMaterial) {
    var _a, _b, _c, _d, _e;
    const isTransparentZWrite = materialProperties.shader === "VRM/UnlitTransparentZWrite";
    const isTransparent = materialProperties.shader === "VRM/UnlitTransparent" || isTransparentZWrite;
    const renderQueueOffsetNumber = this._v0ParseRenderQueue(materialProperties);
    const isCutoff = materialProperties.shader === "VRM/UnlitCutout";
    const alphaMode = isTransparent ? "BLEND" : isCutoff ? "MASK" : "OPAQUE";
    const alphaCutoff = isCutoff ? (_b = (_a = materialProperties.floatProperties) == null ? void 0 : _a["_Cutoff"]) != null ? _b : 0.5 : void 0;
    const textureTransformExt = this._portTextureTransform(materialProperties);
    const baseColorFactor = ((_d = (_c = materialProperties.vectorProperties) == null ? void 0 : _c["_Color"]) != null ? _d : [1, 1, 1, 1]).map(gammaEOTF);
    const baseColorTextureIndex = (_e = materialProperties.textureProperties) == null ? void 0 : _e["_MainTex"];
    const baseColorTexture = baseColorTextureIndex != null ? {
      index: baseColorTextureIndex,
      extensions: __spreadValues2({}, textureTransformExt)
    } : void 0;
    const mtoonExtension = {
      specVersion: "1.0",
      transparentWithZWrite: isTransparentZWrite,
      renderQueueOffsetNumber,
      shadeColorFactor: baseColorFactor,
      shadeMultiplyTexture: baseColorTexture
    };
    return __spreadProps(__spreadValues2({}, schemaMaterial), {
      pbrMetallicRoughness: {
        baseColorFactor,
        baseColorTexture
      },
      alphaMode,
      alphaCutoff,
      extensions: {
        // eslint-disable-next-line @typescript-eslint/naming-convention
        VRMC_materials_mtoon: mtoonExtension
      }
    });
  }
  /**
   * Create a glTF `KHR_texture_transform` extension from v0 texture transform info.
   */
  _portTextureTransform(materialProperties) {
    var _a, _b, _c, _d, _e;
    const textureTransform = (_a = materialProperties.vectorProperties) == null ? void 0 : _a["_MainTex"];
    if (textureTransform == null) {
      return {};
    }
    const offset = [(_b = textureTransform == null ? void 0 : textureTransform[0]) != null ? _b : 0, (_c = textureTransform == null ? void 0 : textureTransform[1]) != null ? _c : 0];
    const scale = [(_d = textureTransform == null ? void 0 : textureTransform[2]) != null ? _d : 1, (_e = textureTransform == null ? void 0 : textureTransform[3]) != null ? _e : 1];
    offset[1] = 1 - scale[1] - offset[1];
    return {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      KHR_texture_transform: { offset, scale }
    };
  }
  /**
   * Convert v0 render order into v1 render order.
   * This uses a map from v0 render queue to v1 compliant render queue offset which is generated in {@link _populateRenderQueueMap}.
   */
  _v0ParseRenderQueue(materialProperties) {
    var _a, _b;
    const isTransparentZWrite = materialProperties.shader === "VRM/UnlitTransparentZWrite";
    const isTransparent = ((_a = materialProperties.keywordMap) == null ? void 0 : _a["_ALPHABLEND_ON"]) != void 0 || materialProperties.shader === "VRM/UnlitTransparent" || isTransparentZWrite;
    const enabledZWrite = ((_b = materialProperties.floatProperties) == null ? void 0 : _b["_ZWrite"]) === 1 || isTransparentZWrite;
    let offset = 0;
    if (isTransparent) {
      const v0Queue = materialProperties.renderQueue;
      if (v0Queue != null) {
        if (enabledZWrite) {
          offset = this._renderQueueMapTransparentZWrite.get(v0Queue);
        } else {
          offset = this._renderQueueMapTransparent.get(v0Queue);
        }
      }
    }
    return offset;
  }
  /**
   * Create a map which maps v0 render queue to v1 compliant render queue offset.
   * This lists up all render queues the model use and creates a map to new render queue offsets in the same order.
   */
  _populateRenderQueueMap(materialPropertiesList) {
    const renderQueuesTransparent = /* @__PURE__ */ new Set();
    const renderQueuesTransparentZWrite = /* @__PURE__ */ new Set();
    materialPropertiesList.forEach((materialProperties) => {
      var _a, _b;
      const isTransparentZWrite = materialProperties.shader === "VRM/UnlitTransparentZWrite";
      const isTransparent = ((_a = materialProperties.keywordMap) == null ? void 0 : _a["_ALPHABLEND_ON"]) != void 0 || materialProperties.shader === "VRM/UnlitTransparent" || isTransparentZWrite;
      const enabledZWrite = ((_b = materialProperties.floatProperties) == null ? void 0 : _b["_ZWrite"]) === 1 || isTransparentZWrite;
      if (isTransparent) {
        const v0Queue = materialProperties.renderQueue;
        if (v0Queue != null) {
          if (enabledZWrite) {
            renderQueuesTransparentZWrite.add(v0Queue);
          } else {
            renderQueuesTransparent.add(v0Queue);
          }
        }
      }
    });
    if (renderQueuesTransparent.size > 10) {
      console.warn(
        `VRMMaterialsV0CompatPlugin: This VRM uses ${renderQueuesTransparent.size} render queues for Transparent materials while VRM 1.0 only supports up to 10 render queues. The model might not be rendered correctly.`
      );
    }
    if (renderQueuesTransparentZWrite.size > 10) {
      console.warn(
        `VRMMaterialsV0CompatPlugin: This VRM uses ${renderQueuesTransparentZWrite.size} render queues for TransparentZWrite materials while VRM 1.0 only supports up to 10 render queues. The model might not be rendered correctly.`
      );
    }
    Array.from(renderQueuesTransparent).sort().forEach((queue, i) => {
      const newQueueOffset = Math.min(Math.max(i - renderQueuesTransparent.size + 1, -9), 0);
      this._renderQueueMapTransparent.set(queue, newQueueOffset);
    });
    Array.from(renderQueuesTransparentZWrite).sort().forEach((queue, i) => {
      const newQueueOffset = Math.min(Math.max(i, 0), 9);
      this._renderQueueMapTransparentZWrite.set(queue, newQueueOffset);
    });
  }
};

// ../three-vrm-node-constraint/lib/three-vrm-node-constraint.module.js
const THREE19 = await importShared('three');

const THREE33 = await importShared('three');

const THREE23 = await importShared('three');

const THREE43 = await importShared('three');

const THREE53 = await importShared('three');

var __async6 = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};
var _v3A6 = new THREE19.Vector3();
var VRMNodeConstraintHelper = class extends THREE19.Group {
  constructor(constraint) {
    super();
    this._attrPosition = new THREE19.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 0]), 3);
    this._attrPosition.setUsage(THREE19.DynamicDrawUsage);
    const geometry = new THREE19.BufferGeometry();
    geometry.setAttribute("position", this._attrPosition);
    const material = new THREE19.LineBasicMaterial({
      color: 16711935,
      depthTest: false,
      depthWrite: false
    });
    this._line = new THREE19.Line(geometry, material);
    this.add(this._line);
    this.constraint = constraint;
  }
  updateMatrixWorld(force) {
    _v3A6.setFromMatrixPosition(this.constraint.destination.matrixWorld);
    this._attrPosition.setXYZ(0, _v3A6.x, _v3A6.y, _v3A6.z);
    if (this.constraint.source) {
      _v3A6.setFromMatrixPosition(this.constraint.source.matrixWorld);
    }
    this._attrPosition.setXYZ(1, _v3A6.x, _v3A6.y, _v3A6.z);
    this._attrPosition.needsUpdate = true;
    super.updateMatrixWorld(force);
  }
};
function decomposePosition(matrix, target) {
  return target.set(matrix.elements[12], matrix.elements[13], matrix.elements[14]);
}
var _v3A22 = new THREE23.Vector3();
var _v3B4 = new THREE23.Vector3();
function decomposeRotation(matrix, target) {
  matrix.decompose(_v3A22, target, _v3B4);
  return target;
}
function quatInvertCompat2(target) {
  if (target.invert) {
    target.invert();
  } else {
    target.inverse();
  }
  return target;
}
var VRMNodeConstraint = class {
  /**
   * @param destination The destination object
   * @param source The source object
   */
  constructor(destination, source) {
    this.destination = destination;
    this.source = source;
    this.weight = 1;
  }
};
var _v3A32 = new THREE33.Vector3();
var _v3B22 = new THREE33.Vector3();
var _v3C2 = new THREE33.Vector3();
var _quatA7 = new THREE33.Quaternion();
var _quatB4 = new THREE33.Quaternion();
var _quatC2 = new THREE33.Quaternion();
var VRMAimConstraint = class extends VRMNodeConstraint {
  /**
   * The aim axis of the constraint.
   */
  get aimAxis() {
    return this._aimAxis;
  }
  /**
   * The aim axis of the constraint.
   */
  set aimAxis(aimAxis) {
    this._aimAxis = aimAxis;
    this._v3AimAxis.set(
      aimAxis === "PositiveX" ? 1 : aimAxis === "NegativeX" ? -1 : 0,
      aimAxis === "PositiveY" ? 1 : aimAxis === "NegativeY" ? -1 : 0,
      aimAxis === "PositiveZ" ? 1 : aimAxis === "NegativeZ" ? -1 : 0
    );
  }
  get dependencies() {
    const set = /* @__PURE__ */ new Set([this.source]);
    if (this.destination.parent) {
      set.add(this.destination.parent);
    }
    return set;
  }
  constructor(destination, source) {
    super(destination, source);
    this._aimAxis = "PositiveX";
    this._v3AimAxis = new THREE33.Vector3(1, 0, 0);
    this._dstRestQuat = new THREE33.Quaternion();
  }
  setInitState() {
    this._dstRestQuat.copy(this.destination.quaternion);
  }
  update() {
    this.destination.updateWorldMatrix(true, false);
    this.source.updateWorldMatrix(true, false);
    const dstParentWorldQuat = _quatA7.identity();
    const invDstParentWorldQuat = _quatB4.identity();
    if (this.destination.parent) {
      decomposeRotation(this.destination.parent.matrixWorld, dstParentWorldQuat);
      quatInvertCompat2(invDstParentWorldQuat.copy(dstParentWorldQuat));
    }
    const a0 = _v3A32.copy(this._v3AimAxis).applyQuaternion(this._dstRestQuat).applyQuaternion(dstParentWorldQuat);
    const a1 = decomposePosition(this.source.matrixWorld, _v3B22).sub(decomposePosition(this.destination.matrixWorld, _v3C2)).normalize();
    const targetQuat = _quatC2.setFromUnitVectors(a0, a1).premultiply(invDstParentWorldQuat).multiply(dstParentWorldQuat).multiply(this._dstRestQuat);
    this.destination.quaternion.copy(this._dstRestQuat).slerp(targetQuat, this.weight);
  }
};
function traverseAncestorsFromRoot(object, callback) {
  const ancestors = [object];
  let head = object.parent;
  while (head !== null) {
    ancestors.unshift(head);
    head = head.parent;
  }
  ancestors.forEach((ancestor) => {
    callback(ancestor);
  });
}
var VRMNodeConstraintManager = class {
  constructor() {
    this._constraints = /* @__PURE__ */ new Set();
    this._objectConstraintsMap = /* @__PURE__ */ new Map();
  }
  get constraints() {
    return this._constraints;
  }
  addConstraint(constraint) {
    this._constraints.add(constraint);
    let objectSet = this._objectConstraintsMap.get(constraint.destination);
    if (objectSet == null) {
      objectSet = /* @__PURE__ */ new Set();
      this._objectConstraintsMap.set(constraint.destination, objectSet);
    }
    objectSet.add(constraint);
  }
  deleteConstraint(constraint) {
    this._constraints.delete(constraint);
    const objectSet = this._objectConstraintsMap.get(constraint.destination);
    objectSet.delete(constraint);
  }
  setInitState() {
    const constraintsTried = /* @__PURE__ */ new Set();
    const constraintsDone = /* @__PURE__ */ new Set();
    for (const constraint of this._constraints) {
      this._processConstraint(constraint, constraintsTried, constraintsDone, (constraint2) => constraint2.setInitState());
    }
  }
  update() {
    const constraintsTried = /* @__PURE__ */ new Set();
    const constraintsDone = /* @__PURE__ */ new Set();
    for (const constraint of this._constraints) {
      this._processConstraint(constraint, constraintsTried, constraintsDone, (constraint2) => constraint2.update());
    }
  }
  /**
   * Update a constraint.
   * If there are other constraints that are dependant, it will try to update them recursively.
   * It might throw an error if there are circular dependencies.
   *
   * Intended to be used in {@link update} and {@link _processConstraint} itself recursively.
   *
   * @param constraint A constraint you want to update
   * @param constraintsTried Set of constraints that are already tried to be updated
   * @param constraintsDone Set of constraints that are already up to date
   */
  _processConstraint(constraint, constraintsTried, constraintsDone, callback) {
    if (constraintsDone.has(constraint)) {
      return;
    }
    if (constraintsTried.has(constraint)) {
      throw new Error("VRMNodeConstraintManager: Circular dependency detected while updating constraints");
    }
    constraintsTried.add(constraint);
    const depObjects = constraint.dependencies;
    for (const depObject of depObjects) {
      traverseAncestorsFromRoot(depObject, (depObjectAncestor) => {
        const objectSet = this._objectConstraintsMap.get(depObjectAncestor);
        if (objectSet) {
          for (const depConstraint of objectSet) {
            this._processConstraint(depConstraint, constraintsTried, constraintsDone, callback);
          }
        }
      });
    }
    callback(constraint);
    constraintsDone.add(constraint);
  }
};
var _quatA22 = new THREE43.Quaternion();
var _quatB22 = new THREE43.Quaternion();
var VRMRotationConstraint = class extends VRMNodeConstraint {
  get dependencies() {
    return /* @__PURE__ */ new Set([this.source]);
  }
  constructor(destination, source) {
    super(destination, source);
    this._dstRestQuat = new THREE43.Quaternion();
    this._invSrcRestQuat = new THREE43.Quaternion();
  }
  setInitState() {
    this._dstRestQuat.copy(this.destination.quaternion);
    quatInvertCompat2(this._invSrcRestQuat.copy(this.source.quaternion));
  }
  update() {
    const srcDeltaQuat = _quatA22.copy(this._invSrcRestQuat).multiply(this.source.quaternion);
    const targetQuat = _quatB22.copy(this._dstRestQuat).multiply(srcDeltaQuat);
    this.destination.quaternion.copy(this._dstRestQuat).slerp(targetQuat, this.weight);
  }
};
var _v3A42 = new THREE53.Vector3();
var _quatA32 = new THREE53.Quaternion();
var _quatB32 = new THREE53.Quaternion();
var VRMRollConstraint = class extends VRMNodeConstraint {
  /**
   * The roll axis of the constraint.
   */
  get rollAxis() {
    return this._rollAxis;
  }
  /**
   * The roll axis of the constraint.
   */
  set rollAxis(rollAxis) {
    this._rollAxis = rollAxis;
    this._v3RollAxis.set(rollAxis === "X" ? 1 : 0, rollAxis === "Y" ? 1 : 0, rollAxis === "Z" ? 1 : 0);
  }
  get dependencies() {
    return /* @__PURE__ */ new Set([this.source]);
  }
  constructor(destination, source) {
    super(destination, source);
    this._rollAxis = "X";
    this._v3RollAxis = new THREE53.Vector3(1, 0, 0);
    this._dstRestQuat = new THREE53.Quaternion();
    this._invDstRestQuat = new THREE53.Quaternion();
    this._invSrcRestQuatMulDstRestQuat = new THREE53.Quaternion();
  }
  setInitState() {
    this._dstRestQuat.copy(this.destination.quaternion);
    quatInvertCompat2(this._invDstRestQuat.copy(this._dstRestQuat));
    quatInvertCompat2(this._invSrcRestQuatMulDstRestQuat.copy(this.source.quaternion)).multiply(this._dstRestQuat);
  }
  update() {
    const quatDelta = _quatA32.copy(this._invDstRestQuat).multiply(this.source.quaternion).multiply(this._invSrcRestQuatMulDstRestQuat);
    const n1 = _v3A42.copy(this._v3RollAxis).applyQuaternion(quatDelta);
    const quatFromTo = _quatB32.setFromUnitVectors(n1, this._v3RollAxis);
    const targetQuat = quatFromTo.premultiply(this._dstRestQuat).multiply(quatDelta);
    this.destination.quaternion.copy(this._dstRestQuat).slerp(targetQuat, this.weight);
  }
};
var POSSIBLE_SPEC_VERSIONS7 = /* @__PURE__ */ new Set(["1.0", "1.0-beta"]);
var vrmBindingVRMNodeConstraintLoaderPlugin = class vrmClassVRMNodeConstraintLoaderPlugin2 {
  get name() {
    return vrmClassVRMNodeConstraintLoaderPlugin2.EXTENSION_NAME;
  }
  constructor(parser, options) {
    this.parser = parser;
    this.helperRoot = options == null ? void 0 : options.helperRoot;
  }
  afterRoot(gltf) {
    return __async6(this, null, function* () {
      gltf.userData.vrmNodeConstraintManager = yield this._import(gltf);
    });
  }
  /**
   * Import constraints from a GLTF and returns a {@link VRMNodeConstraintManager}.
   * It might return `null` instead when it does not need to be created or something go wrong.
   *
   * @param gltf A parsed result of GLTF taken from GLTFLoader
   */
  _import(gltf) {
    return __async6(this, null, function* () {
      var _a;
      const json = this.parser.json;
      const isConstraintsUsed = ((_a = json.extensionsUsed) == null ? void 0 : _a.indexOf(vrmClassVRMNodeConstraintLoaderPlugin2.EXTENSION_NAME)) !== -1;
      if (!isConstraintsUsed) {
        return null;
      }
      const manager = new VRMNodeConstraintManager();
      const threeNodes = yield this.parser.getDependencies("node");
      threeNodes.forEach((node, nodeIndex) => {
        var _a2;
        const schemaNode = json.nodes[nodeIndex];
        const extension = (_a2 = schemaNode == null ? void 0 : schemaNode.extensions) == null ? void 0 : _a2[vrmClassVRMNodeConstraintLoaderPlugin2.EXTENSION_NAME];
        if (extension == null) {
          return;
        }
        const specVersion = extension.specVersion;
        if (!POSSIBLE_SPEC_VERSIONS7.has(specVersion)) {
          console.warn(
            `VRMNodeConstraintLoaderPlugin: Unknown ${vrmClassVRMNodeConstraintLoaderPlugin2.EXTENSION_NAME} specVersion "${specVersion}"`
          );
          return;
        }
        const constraintDef = extension.constraint;
        if (constraintDef.roll != null) {
          const constraint = this._importRollConstraint(node, threeNodes, constraintDef.roll);
          manager.addConstraint(constraint);
        } else if (constraintDef.aim != null) {
          const constraint = this._importAimConstraint(node, threeNodes, constraintDef.aim);
          manager.addConstraint(constraint);
        } else if (constraintDef.rotation != null) {
          const constraint = this._importRotationConstraint(node, threeNodes, constraintDef.rotation);
          manager.addConstraint(constraint);
        }
      });
      gltf.scene.updateMatrixWorld();
      manager.setInitState();
      return manager;
    });
  }
  _importRollConstraint(destination, nodes, rollConstraintDef) {
    const { source: sourceIndex, rollAxis, weight } = rollConstraintDef;
    const source = nodes[sourceIndex];
    const constraint = new VRMRollConstraint(destination, source);
    if (rollAxis != null) {
      constraint.rollAxis = rollAxis;
    }
    if (weight != null) {
      constraint.weight = weight;
    }
    if (this.helperRoot) {
      const helper = new VRMNodeConstraintHelper(constraint);
      this.helperRoot.add(helper);
    }
    return constraint;
  }
  _importAimConstraint(destination, nodes, aimConstraintDef) {
    const { source: sourceIndex, aimAxis, weight } = aimConstraintDef;
    const source = nodes[sourceIndex];
    const constraint = new VRMAimConstraint(destination, source);
    if (aimAxis != null) {
      constraint.aimAxis = aimAxis;
    }
    if (weight != null) {
      constraint.weight = weight;
    }
    if (this.helperRoot) {
      const helper = new VRMNodeConstraintHelper(constraint);
      this.helperRoot.add(helper);
    }
    return constraint;
  }
  _importRotationConstraint(destination, nodes, rotationConstraintDef) {
    const { source: sourceIndex, weight } = rotationConstraintDef;
    const source = nodes[sourceIndex];
    const constraint = new VRMRotationConstraint(destination, source);
    if (weight != null) {
      constraint.weight = weight;
    }
    if (this.helperRoot) {
      const helper = new VRMNodeConstraintHelper(constraint);
      this.helperRoot.add(helper);
    }
    return constraint;
  }
};
Object.defineProperty(vrmBindingVRMNodeConstraintLoaderPlugin, "name", { value: "_VRMNodeConstraintLoaderPlugin2", configurable: true });
vrmBindingVRMNodeConstraintLoaderPlugin.EXTENSION_NAME = "VRMC_node_constraint";
var VRMNodeConstraintLoaderPlugin = vrmBindingVRMNodeConstraintLoaderPlugin;

// ../three-vrm-springbone/lib/three-vrm-springbone.module.js
const THREE72 = await importShared('three');

const THREE20 = await importShared('three');

const THREE24 = await importShared('three');

const THREE34 = await importShared('three');

const THREE44 = await importShared('three');

const THREE54 = await importShared('three');

const THREE62 = await importShared('three');

const THREE92 = await importShared('three');

const THREE82 = await importShared('three');

const THREE102 = await importShared('three');

const THREE132 = await importShared('three');

const THREE122 = await importShared('three');

const THREE112 = await importShared('three');

const THREE142 = await importShared('three');

var __async7 = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};
var VRMSpringBoneColliderShape = class {
};
var _v3A7 = new THREE20.Vector3();
var _v3B5 = new THREE20.Vector3();
var VRMSpringBoneColliderShapeCapsule = class extends VRMSpringBoneColliderShape {
  get type() {
    return "capsule";
  }
  constructor(params) {
    var _a, _b, _c, _d;
    super();
    this.offset = (_a = params == null ? void 0 : params.offset) != null ? _a : new THREE20.Vector3(0, 0, 0);
    this.tail = (_b = params == null ? void 0 : params.tail) != null ? _b : new THREE20.Vector3(0, 0, 0);
    this.radius = (_c = params == null ? void 0 : params.radius) != null ? _c : 0;
    this.inside = (_d = params == null ? void 0 : params.inside) != null ? _d : false;
  }
  calculateCollision(colliderMatrix, objectPosition, objectRadius, target) {
    _v3A7.setFromMatrixPosition(colliderMatrix);
    _v3B5.subVectors(this.tail, this.offset).applyMatrix4(colliderMatrix);
    _v3B5.sub(_v3A7);
    const lengthSqCapsule = _v3B5.lengthSq();
    target.copy(objectPosition).sub(_v3A7);
    const dot = _v3B5.dot(target);
    if (dot <= 0) ; else if (lengthSqCapsule <= dot) {
      target.sub(_v3B5);
    } else {
      _v3B5.multiplyScalar(dot / lengthSqCapsule);
      target.sub(_v3B5);
    }
    const length = target.length();
    const distance = this.inside ? this.radius - objectRadius - length : length - objectRadius - this.radius;
    if (distance < 0) {
      target.multiplyScalar(1 / length);
      if (this.inside) {
        target.negate();
      }
    }
    return distance;
  }
};
var _v3A23 = new THREE24.Vector3();
var _mat3A = new THREE24.Matrix3();
var VRMSpringBoneColliderShapePlane = class extends VRMSpringBoneColliderShape {
  get type() {
    return "plane";
  }
  constructor(params) {
    var _a, _b;
    super();
    this.offset = (_a = params == null ? void 0 : params.offset) != null ? _a : new THREE24.Vector3(0, 0, 0);
    this.normal = (_b = params == null ? void 0 : params.normal) != null ? _b : new THREE24.Vector3(0, 0, 1);
  }
  calculateCollision(colliderMatrix, objectPosition, objectRadius, target) {
    target.setFromMatrixPosition(colliderMatrix);
    target.negate().add(objectPosition);
    _mat3A.getNormalMatrix(colliderMatrix);
    _v3A23.copy(this.normal).applyNormalMatrix(_mat3A).normalize();
    const distance = target.dot(_v3A23) - objectRadius;
    target.copy(_v3A23);
    return distance;
  }
};
var _v3A33 = new THREE34.Vector3();
var VRMSpringBoneColliderShapeSphere = class extends VRMSpringBoneColliderShape {
  get type() {
    return "sphere";
  }
  constructor(params) {
    var _a, _b, _c;
    super();
    this.offset = (_a = params == null ? void 0 : params.offset) != null ? _a : new THREE34.Vector3(0, 0, 0);
    this.radius = (_b = params == null ? void 0 : params.radius) != null ? _b : 0;
    this.inside = (_c = params == null ? void 0 : params.inside) != null ? _c : false;
  }
  calculateCollision(colliderMatrix, objectPosition, objectRadius, target) {
    target.subVectors(objectPosition, _v3A33.setFromMatrixPosition(colliderMatrix));
    const length = target.length();
    const distance = this.inside ? this.radius - objectRadius - length : length - objectRadius - this.radius;
    if (distance < 0) {
      target.multiplyScalar(1 / length);
      if (this.inside) {
        target.negate();
      }
    }
    return distance;
  }
};
var _v3A43 = new THREE44.Vector3();
var ColliderShapeCapsuleBufferGeometry = class extends THREE44.BufferGeometry {
  constructor(shape) {
    super();
    this.worldScale = 1;
    this._currentRadius = 0;
    this._currentOffset = new THREE44.Vector3();
    this._currentTail = new THREE44.Vector3();
    this._shape = shape;
    this._attrPos = new THREE44.BufferAttribute(new Float32Array(396), 3);
    this.setAttribute("position", this._attrPos);
    this._attrIndex = new THREE44.BufferAttribute(new Uint16Array(264), 1);
    this.setIndex(this._attrIndex);
    this._buildIndex();
    this.update();
  }
  update() {
    let shouldUpdateGeometry = false;
    const radius = this._shape.radius / this.worldScale;
    if (this._currentRadius !== radius) {
      this._currentRadius = radius;
      shouldUpdateGeometry = true;
    }
    if (!this._currentOffset.equals(this._shape.offset)) {
      this._currentOffset.copy(this._shape.offset);
      shouldUpdateGeometry = true;
    }
    const tail = _v3A43.copy(this._shape.tail).divideScalar(this.worldScale);
    if (this._currentTail.distanceToSquared(tail) > 1e-10) {
      this._currentTail.copy(tail);
      shouldUpdateGeometry = true;
    }
    if (shouldUpdateGeometry) {
      this._buildPosition();
    }
  }
  _buildPosition() {
    _v3A43.copy(this._currentTail).sub(this._currentOffset);
    const l = _v3A43.length() / this._currentRadius;
    for (let i = 0; i <= 16; i++) {
      const t = i / 16 * Math.PI;
      this._attrPos.setXYZ(i, -Math.sin(t), -Math.cos(t), 0);
      this._attrPos.setXYZ(17 + i, l + Math.sin(t), Math.cos(t), 0);
      this._attrPos.setXYZ(34 + i, -Math.sin(t), 0, -Math.cos(t));
      this._attrPos.setXYZ(51 + i, l + Math.sin(t), 0, Math.cos(t));
    }
    for (let i = 0; i < 32; i++) {
      const t = i / 16 * Math.PI;
      this._attrPos.setXYZ(68 + i, 0, Math.sin(t), Math.cos(t));
      this._attrPos.setXYZ(100 + i, l, Math.sin(t), Math.cos(t));
    }
    const theta = Math.atan2(_v3A43.y, Math.sqrt(_v3A43.x * _v3A43.x + _v3A43.z * _v3A43.z));
    const phi = -Math.atan2(_v3A43.z, _v3A43.x);
    this.rotateZ(theta);
    this.rotateY(phi);
    this.scale(this._currentRadius, this._currentRadius, this._currentRadius);
    this.translate(this._currentOffset.x, this._currentOffset.y, this._currentOffset.z);
    this._attrPos.needsUpdate = true;
  }
  _buildIndex() {
    for (let i = 0; i < 34; i++) {
      const i1 = (i + 1) % 34;
      this._attrIndex.setXY(i * 2, i, i1);
      this._attrIndex.setXY(68 + i * 2, 34 + i, 34 + i1);
    }
    for (let i = 0; i < 32; i++) {
      const i1 = (i + 1) % 32;
      this._attrIndex.setXY(136 + i * 2, 68 + i, 68 + i1);
      this._attrIndex.setXY(200 + i * 2, 100 + i, 100 + i1);
    }
    this._attrIndex.needsUpdate = true;
  }
};
var ColliderShapePlaneBufferGeometry = class extends THREE54.BufferGeometry {
  constructor(shape) {
    super();
    this.worldScale = 1;
    this._currentOffset = new THREE54.Vector3();
    this._currentNormal = new THREE54.Vector3();
    this._shape = shape;
    this._attrPos = new THREE54.BufferAttribute(new Float32Array(6 * 3), 3);
    this.setAttribute("position", this._attrPos);
    this._attrIndex = new THREE54.BufferAttribute(new Uint16Array(10), 1);
    this.setIndex(this._attrIndex);
    this._buildIndex();
    this.update();
  }
  update() {
    let shouldUpdateGeometry = false;
    if (!this._currentOffset.equals(this._shape.offset)) {
      this._currentOffset.copy(this._shape.offset);
      shouldUpdateGeometry = true;
    }
    if (!this._currentNormal.equals(this._shape.normal)) {
      this._currentNormal.copy(this._shape.normal);
      shouldUpdateGeometry = true;
    }
    if (shouldUpdateGeometry) {
      this._buildPosition();
    }
  }
  _buildPosition() {
    this._attrPos.setXYZ(0, -0.5, -0.5, 0);
    this._attrPos.setXYZ(1, 0.5, -0.5, 0);
    this._attrPos.setXYZ(2, 0.5, 0.5, 0);
    this._attrPos.setXYZ(3, -0.5, 0.5, 0);
    this._attrPos.setXYZ(4, 0, 0, 0);
    this._attrPos.setXYZ(5, 0, 0, 0.25);
    this.translate(this._currentOffset.x, this._currentOffset.y, this._currentOffset.z);
    this.lookAt(this._currentNormal);
    this._attrPos.needsUpdate = true;
  }
  _buildIndex() {
    this._attrIndex.setXY(0, 0, 1);
    this._attrIndex.setXY(2, 1, 2);
    this._attrIndex.setXY(4, 2, 3);
    this._attrIndex.setXY(6, 3, 0);
    this._attrIndex.setXY(8, 4, 5);
    this._attrIndex.needsUpdate = true;
  }
};
var ColliderShapeSphereBufferGeometry = class extends THREE62.BufferGeometry {
  constructor(shape) {
    super();
    this.worldScale = 1;
    this._currentRadius = 0;
    this._currentOffset = new THREE62.Vector3();
    this._shape = shape;
    this._attrPos = new THREE62.BufferAttribute(new Float32Array(32 * 3 * 3), 3);
    this.setAttribute("position", this._attrPos);
    this._attrIndex = new THREE62.BufferAttribute(new Uint16Array(64 * 3), 1);
    this.setIndex(this._attrIndex);
    this._buildIndex();
    this.update();
  }
  update() {
    let shouldUpdateGeometry = false;
    const radius = this._shape.radius / this.worldScale;
    if (this._currentRadius !== radius) {
      this._currentRadius = radius;
      shouldUpdateGeometry = true;
    }
    if (!this._currentOffset.equals(this._shape.offset)) {
      this._currentOffset.copy(this._shape.offset);
      shouldUpdateGeometry = true;
    }
    if (shouldUpdateGeometry) {
      this._buildPosition();
    }
  }
  _buildPosition() {
    for (let i = 0; i < 32; i++) {
      const t = i / 16 * Math.PI;
      this._attrPos.setXYZ(i, Math.cos(t), Math.sin(t), 0);
      this._attrPos.setXYZ(32 + i, 0, Math.cos(t), Math.sin(t));
      this._attrPos.setXYZ(64 + i, Math.sin(t), 0, Math.cos(t));
    }
    this.scale(this._currentRadius, this._currentRadius, this._currentRadius);
    this.translate(this._currentOffset.x, this._currentOffset.y, this._currentOffset.z);
    this._attrPos.needsUpdate = true;
  }
  _buildIndex() {
    for (let i = 0; i < 32; i++) {
      const i1 = (i + 1) % 32;
      this._attrIndex.setXY(i * 2, i, i1);
      this._attrIndex.setXY(64 + i * 2, 32 + i, 32 + i1);
      this._attrIndex.setXY(128 + i * 2, 64 + i, 64 + i1);
    }
    this._attrIndex.needsUpdate = true;
  }
};
var _v3A52 = new THREE72.Vector3();
var VRMSpringBoneColliderHelper = class extends THREE72.Group {
  constructor(collider) {
    super();
    this.matrixAutoUpdate = false;
    this.collider = collider;
    if (this.collider.shape instanceof VRMSpringBoneColliderShapeSphere) {
      this._geometry = new ColliderShapeSphereBufferGeometry(this.collider.shape);
    } else if (this.collider.shape instanceof VRMSpringBoneColliderShapeCapsule) {
      this._geometry = new ColliderShapeCapsuleBufferGeometry(this.collider.shape);
    } else if (this.collider.shape instanceof VRMSpringBoneColliderShapePlane) {
      this._geometry = new ColliderShapePlaneBufferGeometry(this.collider.shape);
    } else {
      throw new Error("VRMSpringBoneColliderHelper: Unknown collider shape type detected");
    }
    const material = new THREE72.LineBasicMaterial({
      color: 16711935,
      depthTest: false,
      depthWrite: false
    });
    this._line = new THREE72.LineSegments(this._geometry, material);
    this.add(this._line);
  }
  dispose() {
    this._geometry.dispose();
  }
  updateMatrixWorld(force) {
    this.collider.updateWorldMatrix(true, false);
    this.matrix.copy(this.collider.matrixWorld);
    const matrixWorldElements = this.matrix.elements;
    this._geometry.worldScale = _v3A52.set(matrixWorldElements[0], matrixWorldElements[1], matrixWorldElements[2]).length();
    this._geometry.update();
    super.updateMatrixWorld(force);
  }
};
var SpringBoneBufferGeometry = class extends THREE82.BufferGeometry {
  constructor(springBone) {
    super();
    this.worldScale = 1;
    this._currentRadius = 0;
    this._currentTail = new THREE82.Vector3();
    this._springBone = springBone;
    this._attrPos = new THREE82.BufferAttribute(new Float32Array(294), 3);
    this.setAttribute("position", this._attrPos);
    this._attrIndex = new THREE82.BufferAttribute(new Uint16Array(194), 1);
    this.setIndex(this._attrIndex);
    this._buildIndex();
    this.update();
  }
  update() {
    let shouldUpdateGeometry = false;
    const radius = this._springBone.settings.hitRadius / this.worldScale;
    if (this._currentRadius !== radius) {
      this._currentRadius = radius;
      shouldUpdateGeometry = true;
    }
    if (!this._currentTail.equals(this._springBone.initialLocalChildPosition)) {
      this._currentTail.copy(this._springBone.initialLocalChildPosition);
      shouldUpdateGeometry = true;
    }
    if (shouldUpdateGeometry) {
      this._buildPosition();
    }
  }
  _buildPosition() {
    for (let i = 0; i < 32; i++) {
      const t = i / 16 * Math.PI;
      this._attrPos.setXYZ(i, Math.cos(t), Math.sin(t), 0);
      this._attrPos.setXYZ(32 + i, 0, Math.cos(t), Math.sin(t));
      this._attrPos.setXYZ(64 + i, Math.sin(t), 0, Math.cos(t));
    }
    this.scale(this._currentRadius, this._currentRadius, this._currentRadius);
    this.translate(this._currentTail.x, this._currentTail.y, this._currentTail.z);
    this._attrPos.setXYZ(96, 0, 0, 0);
    this._attrPos.setXYZ(97, this._currentTail.x, this._currentTail.y, this._currentTail.z);
    this._attrPos.needsUpdate = true;
  }
  _buildIndex() {
    for (let i = 0; i < 32; i++) {
      const i1 = (i + 1) % 32;
      this._attrIndex.setXY(i * 2, i, i1);
      this._attrIndex.setXY(64 + i * 2, 32 + i, 32 + i1);
      this._attrIndex.setXY(128 + i * 2, 64 + i, 64 + i1);
    }
    this._attrIndex.setXY(192, 96, 97);
    this._attrIndex.needsUpdate = true;
  }
};
var _v3A62 = new THREE92.Vector3();
var VRMSpringBoneJointHelper = class extends THREE92.Group {
  constructor(springBone) {
    super();
    this.matrixAutoUpdate = false;
    this.springBone = springBone;
    this._geometry = new SpringBoneBufferGeometry(this.springBone);
    const material = new THREE92.LineBasicMaterial({
      color: 16776960,
      depthTest: false,
      depthWrite: false
    });
    this._line = new THREE92.LineSegments(this._geometry, material);
    this.add(this._line);
  }
  dispose() {
    this._geometry.dispose();
  }
  updateMatrixWorld(force) {
    this.springBone.bone.updateWorldMatrix(true, false);
    this.matrix.copy(this.springBone.bone.matrixWorld);
    const matrixWorldElements = this.matrix.elements;
    this._geometry.worldScale = _v3A62.set(matrixWorldElements[0], matrixWorldElements[1], matrixWorldElements[2]).length();
    this._geometry.update();
    super.updateMatrixWorld(force);
  }
};
var VRMSpringBoneCollider$1 = class VRMSpringBoneCollider extends THREE102.Object3D {
  constructor(shape) {
    super();
    this.colliderMatrix = new THREE102.Matrix4();
    this.shape = shape;
  }
  updateWorldMatrix(updateParents, updateChildren) {
    super.updateWorldMatrix(updateParents, updateChildren);
    updateColliderMatrix(this.colliderMatrix, this.matrixWorld, this.shape.offset);
  }
};
function updateColliderMatrix(colliderMatrix, matrixWorld, offset) {
  const me = matrixWorld.elements;
  colliderMatrix.copy(matrixWorld);
  if (offset) {
    colliderMatrix.elements[12] = me[0] * offset.x + me[4] * offset.y + me[8] * offset.z + me[12];
    colliderMatrix.elements[13] = me[1] * offset.x + me[5] * offset.y + me[9] * offset.z + me[13];
    colliderMatrix.elements[14] = me[2] * offset.x + me[6] * offset.y + me[10] * offset.z + me[14];
  }
}
var _matA = new THREE112.Matrix4();
function mat4InvertCompat(target) {
  if (target.invert) {
    target.invert();
  } else {
    target.getInverse(_matA.copy(target));
  }
  return target;
}
var Matrix4InverseCache = class {
  constructor(matrix) {
    this._inverseCache = new THREE122.Matrix4();
    this._shouldUpdateInverse = true;
    this.matrix = matrix;
    const handler = {
      set: (obj, prop, newVal) => {
        this._shouldUpdateInverse = true;
        obj[prop] = newVal;
        return true;
      }
    };
    this._originalElements = matrix.elements;
    matrix.elements = new Proxy(matrix.elements, handler);
  }
  /**
   * Inverse of given matrix.
   * Note that it will return its internal private instance.
   * Make sure copying this before mutate this.
   */
  get inverse() {
    if (this._shouldUpdateInverse) {
      mat4InvertCompat(this._inverseCache.copy(this.matrix));
      this._shouldUpdateInverse = false;
    }
    return this._inverseCache;
  }
  revert() {
    this.matrix.elements = this._originalElements;
  }
};
var IDENTITY_MATRIX4 = new THREE132.Matrix4();
var _v3A72 = new THREE132.Vector3();
var _v3B23 = new THREE132.Vector3();
var vrmSpringBoneWorldSpacePosition = new THREE132.Vector3();
var _nextTail = new THREE132.Vector3();
var _matA2 = new THREE132.Matrix4();
var VRMSpringBoneJoint$1 = class VRMSpringBoneJoint {
  /**
   * Create a new VRMSpringBone.
   *
   * @param bone An Object3D that will be attached to this bone
   * @param child An Object3D that will be used as a tail of this spring bone. It can be null when the spring bone is imported from VRM 0.0
   * @param settings Several parameters related to behavior of the spring bone
   * @param colliderGroups Collider groups that will be collided with this spring bone
   */
  constructor(bone, child, settings = {}, colliderGroups = []) {
    this._currentTail = new THREE132.Vector3();
    this._prevTail = new THREE132.Vector3();
    this._boneAxis = new THREE132.Vector3();
    this._worldSpaceBoneLength = 0;
    this._center = null;
    this._initialLocalMatrix = new THREE132.Matrix4();
    this._initialLocalRotation = new THREE132.Quaternion();
    this._initialLocalChildPosition = new THREE132.Vector3();
    var _a, _b, _c, _d, _e, _f;
    this.bone = bone;
    this.bone.matrixAutoUpdate = false;
    this.child = child;
    this.settings = {
      hitRadius: (_a = settings.hitRadius) != null ? _a : 0,
      stiffness: (_b = settings.stiffness) != null ? _b : 1,
      gravityPower: (_c = settings.gravityPower) != null ? _c : 0,
      gravityDir: (_e = (_d = settings.gravityDir) == null ? void 0 : _d.clone()) != null ? _e : new THREE132.Vector3(0, -1, 0),
      dragForce: (_f = settings.dragForce) != null ? _f : 0.4
    };
    this.colliderGroups = colliderGroups;
  }
  /**
   * Set of dependencies that need to be updated before this joint.
   */
  get dependencies() {
    const set = /* @__PURE__ */ new Set();
    const parent = this.bone.parent;
    if (parent) {
      set.add(parent);
    }
    for (let cg = 0; cg < this.colliderGroups.length; cg++) {
      for (let c = 0; c < this.colliderGroups[cg].colliders.length; c++) {
        set.add(this.colliderGroups[cg].colliders[c]);
      }
    }
    return set;
  }
  get center() {
    return this._center;
  }
  set center(center) {
    var _a;
    if ((_a = this._center) == null ? void 0 : _a.userData.inverseCacheProxy) {
      this._center.userData.inverseCacheProxy.revert();
      delete this._center.userData.inverseCacheProxy;
    }
    this._center = center;
    if (this._center) {
      if (!this._center.userData.inverseCacheProxy) {
        this._center.userData.inverseCacheProxy = new Matrix4InverseCache(this._center.matrixWorld);
      }
    }
  }
  get initialLocalChildPosition() {
    return this._initialLocalChildPosition;
  }
  /**
   * Returns the world matrix of its parent object.
   * Note that it returns a reference to the matrix. Don't mutate this directly!
   */
  get _parentMatrixWorld() {
    return this.bone.parent ? this.bone.parent.matrixWorld : IDENTITY_MATRIX4;
  }
  /**
   * Set the initial state of this spring bone.
   * You might want to call {@link VRMSpringBoneManager.setInitState} instead.
   */
  setInitState() {
    this._initialLocalMatrix.copy(this.bone.matrix);
    this._initialLocalRotation.copy(this.bone.quaternion);
    if (this.child) {
      this._initialLocalChildPosition.copy(this.child.position);
    } else {
      this._initialLocalChildPosition.copy(this.bone.position).normalize().multiplyScalar(0.07);
    }
    const matrixWorldToCenter = this._getMatrixWorldToCenter();
    this.bone.localToWorld(this._currentTail.copy(this._initialLocalChildPosition)).applyMatrix4(matrixWorldToCenter);
    this._prevTail.copy(this._currentTail);
    this._boneAxis.copy(this._initialLocalChildPosition).normalize();
  }
  /**
   * Reset the state of this bone.
   * You might want to call {@link VRMSpringBoneManager.reset} instead.
   */
  reset() {
    this.bone.quaternion.copy(this._initialLocalRotation);
    this.bone.updateMatrix();
    this.bone.matrixWorld.multiplyMatrices(this._parentMatrixWorld, this.bone.matrix);
    const matrixWorldToCenter = this._getMatrixWorldToCenter();
    this.bone.localToWorld(this._currentTail.copy(this._initialLocalChildPosition)).applyMatrix4(matrixWorldToCenter);
    this._prevTail.copy(this._currentTail);
  }
  /**
   * Update the state of this bone.
   * You might want to call {@link VRMSpringBoneManager.update} instead.
   *
   * @param delta deltaTime
   */
  update(delta) {
    if (delta <= 0) return;
    this._calcWorldSpaceBoneLength();
    const worldSpaceBoneAxis = _v3B23.copy(this._boneAxis).transformDirection(this._initialLocalMatrix).transformDirection(this._parentMatrixWorld);
    _nextTail.copy(this._currentTail).add(_v3A72.subVectors(this._currentTail, this._prevTail).multiplyScalar(1 - this.settings.dragForce)).applyMatrix4(this._getMatrixCenterToWorld()).addScaledVector(worldSpaceBoneAxis, this.settings.stiffness * delta).addScaledVector(this.settings.gravityDir, this.settings.gravityPower * delta);
    vrmSpringBoneWorldSpacePosition.setFromMatrixPosition(this.bone.matrixWorld);
    _nextTail.sub(vrmSpringBoneWorldSpacePosition).normalize().multiplyScalar(this._worldSpaceBoneLength).add(vrmSpringBoneWorldSpacePosition);
    this._collision(_nextTail);
    this._prevTail.copy(this._currentTail);
    this._currentTail.copy(_nextTail).applyMatrix4(this._getMatrixWorldToCenter());
    const worldSpaceInitialMatrixInv = _matA2.multiplyMatrices(this._parentMatrixWorld, this._initialLocalMatrix).invert();
    this.bone.quaternion.setFromUnitVectors(this._boneAxis, _v3A72.copy(_nextTail).applyMatrix4(worldSpaceInitialMatrixInv).normalize()).premultiply(this._initialLocalRotation);
    this.bone.updateMatrix();
    this.bone.matrixWorld.multiplyMatrices(this._parentMatrixWorld, this.bone.matrix);
  }
  /**
   * Do collision math against every colliders attached to this bone.
   *
   * @param tail The tail you want to process
   */
  _collision(tail) {
    for (let cg = 0; cg < this.colliderGroups.length; cg++) {
      for (let c = 0; c < this.colliderGroups[cg].colliders.length; c++) {
        const collider = this.colliderGroups[cg].colliders[c];
        const dist = collider.shape.calculateCollision(collider.colliderMatrix, tail, this.settings.hitRadius, _v3A72);
        if (dist < 0) {
          tail.addScaledVector(_v3A72, -dist);
          tail.sub(vrmSpringBoneWorldSpacePosition);
          const length = tail.length();
          tail.multiplyScalar(this._worldSpaceBoneLength / length).add(vrmSpringBoneWorldSpacePosition);
        }
      }
    }
  }
  /**
   * Calculate the {@link _worldSpaceBoneLength}.
   * Intended to be used in {@link update}.
   */
  _calcWorldSpaceBoneLength() {
    _v3A72.setFromMatrixPosition(this.bone.matrixWorld);
    if (this.child) {
      _v3B23.setFromMatrixPosition(this.child.matrixWorld);
    } else {
      _v3B23.copy(this._initialLocalChildPosition);
      _v3B23.applyMatrix4(this.bone.matrixWorld);
    }
    this._worldSpaceBoneLength = _v3A72.sub(_v3B23).length();
  }
  /**
   * Create a matrix that converts center space into world space.
   */
  _getMatrixCenterToWorld() {
    return this._center ? this._center.matrixWorld : IDENTITY_MATRIX4;
  }
  /**
   * Create a matrix that converts world space into center space.
   */
  _getMatrixWorldToCenter() {
    return this._center ? this._center.userData.inverseCacheProxy.inverse : IDENTITY_MATRIX4;
  }
};
function traverseAncestorsFromRoot2(object, callback) {
  const ancestors = [];
  let head = object;
  while (head !== null) {
    ancestors.unshift(head);
    head = head.parent;
  }
  ancestors.forEach((ancestor) => {
    callback(ancestor);
  });
}
function traverseChildrenUntilConditionMet(object, callback) {
  object.children.forEach((child) => {
    const result = callback(child);
    if (!result) {
      traverseChildrenUntilConditionMet(child, callback);
    }
  });
}
function lowestCommonAncestor(objects) {
  var _a;
  const sharedAncestors = /* @__PURE__ */ new Map();
  for (const object of objects) {
    let current = object;
    do {
      const newValue = ((_a = sharedAncestors.get(current)) != null ? _a : 0) + 1;
      if (newValue === objects.size) {
        return current;
      }
      sharedAncestors.set(current, newValue);
      current = current.parent;
    } while (current !== null);
  }
  return null;
}
var VRMSpringBoneManager$1 = class VRMSpringBoneManager {
  constructor() {
    this._joints = /* @__PURE__ */ new Set();
    this._sortedJoints = [];
    this._hasWarnedCircularDependency = false;
    this._ancestors = [];
    this._objectSpringBonesMap = /* @__PURE__ */ new Map();
    this._isSortedJointsDirty = false;
    this._relevantChildrenUpdated = this._relevantChildrenUpdated.bind(this);
  }
  get joints() {
    return this._joints;
  }
  /**
   * @deprecated Use {@link joints} instead.
   */
  get springBones() {
    console.warn("VRMSpringBoneManager: springBones is deprecated. use joints instead.");
    return this._joints;
  }
  get colliderGroups() {
    const set = /* @__PURE__ */ new Set();
    this._joints.forEach((springBone) => {
      springBone.colliderGroups.forEach((colliderGroup) => {
        set.add(colliderGroup);
      });
    });
    return Array.from(set);
  }
  get colliders() {
    const set = /* @__PURE__ */ new Set();
    this.colliderGroups.forEach((colliderGroup) => {
      colliderGroup.colliders.forEach((collider) => {
        set.add(collider);
      });
    });
    return Array.from(set);
  }
  addJoint(joint) {
    this._joints.add(joint);
    let objectSet = this._objectSpringBonesMap.get(joint.bone);
    if (objectSet == null) {
      objectSet = /* @__PURE__ */ new Set();
      this._objectSpringBonesMap.set(joint.bone, objectSet);
    }
    objectSet.add(joint);
    this._isSortedJointsDirty = true;
  }
  /**
   * @deprecated Use {@link addJoint} instead.
   */
  addSpringBone(joint) {
    console.warn("VRMSpringBoneManager: addSpringBone() is deprecated. use addJoint() instead.");
    this.addJoint(joint);
  }
  deleteJoint(joint) {
    this._joints.delete(joint);
    const objectSet = this._objectSpringBonesMap.get(joint.bone);
    objectSet.delete(joint);
    this._isSortedJointsDirty = true;
  }
  /**
   * @deprecated Use {@link deleteJoint} instead.
   */
  deleteSpringBone(joint) {
    console.warn("VRMSpringBoneManager: deleteSpringBone() is deprecated. use deleteJoint() instead.");
    this.deleteJoint(joint);
  }
  setInitState() {
    this._sortJoints();
    for (let i = 0; i < this._sortedJoints.length; i++) {
      const springBone = this._sortedJoints[i];
      springBone.bone.updateMatrix();
      springBone.bone.updateWorldMatrix(false, false);
      springBone.setInitState();
    }
  }
  reset() {
    this._sortJoints();
    for (let i = 0; i < this._sortedJoints.length; i++) {
      const springBone = this._sortedJoints[i];
      springBone.bone.updateMatrix();
      springBone.bone.updateWorldMatrix(false, false);
      springBone.reset();
    }
  }
  update(delta) {
    this._sortJoints();
    for (let i = 0; i < this._ancestors.length; i++) {
      this._ancestors[i].updateWorldMatrix(i === 0, false);
    }
    for (let i = 0; i < this._sortedJoints.length; i++) {
      const springBone = this._sortedJoints[i];
      springBone.bone.updateMatrix();
      springBone.bone.updateWorldMatrix(false, false);
      springBone.update(delta);
      traverseChildrenUntilConditionMet(springBone.bone, this._relevantChildrenUpdated);
    }
  }
  /**
   * Sorts the joints ensuring they are updated in the correct order taking dependencies into account.
   *
   * This method updates {@link _sortedJoints} and {@link _ancestors}.
   * Make sure to call this before using them.
   */
  _sortJoints() {
    if (!this._isSortedJointsDirty) {
      return;
    }
    const springBoneOrder = [];
    const springBonesTried = /* @__PURE__ */ new Set();
    const springBonesDone = /* @__PURE__ */ new Set();
    const ancestors = /* @__PURE__ */ new Set();
    for (const springBone of this._joints) {
      this._insertJointSort(springBone, springBonesTried, springBonesDone, springBoneOrder, ancestors);
    }
    this._sortedJoints = springBoneOrder;
    const lca = lowestCommonAncestor(ancestors);
    this._ancestors = [];
    if (lca) {
      this._ancestors.push(lca);
      traverseChildrenUntilConditionMet(lca, (object) => {
        var _a, _b;
        if (((_b = (_a = this._objectSpringBonesMap.get(object)) == null ? void 0 : _a.size) != null ? _b : 0) > 0) {
          return true;
        }
        this._ancestors.push(object);
        return false;
      });
    }
    this._isSortedJointsDirty = false;
  }
  _insertJointSort(springBone, springBonesTried, springBonesDone, springBoneOrder, ancestors) {
    if (springBonesDone.has(springBone)) {
      return;
    }
    if (springBonesTried.has(springBone)) {
      if (!this._hasWarnedCircularDependency) {
        console.warn("VRMSpringBoneManager: Circular dependency detected");
        this._hasWarnedCircularDependency = true;
      }
      return;
    }
    springBonesTried.add(springBone);
    const depObjects = springBone.dependencies;
    for (const depObject of depObjects) {
      let encounteredSpringBone = false;
      let ancestor = null;
      traverseAncestorsFromRoot2(depObject, (depObjectAncestor) => {
        const objectSet = this._objectSpringBonesMap.get(depObjectAncestor);
        if (objectSet) {
          for (const depSpringBone of objectSet) {
            encounteredSpringBone = true;
            this._insertJointSort(depSpringBone, springBonesTried, springBonesDone, springBoneOrder, ancestors);
          }
        } else if (!encounteredSpringBone) {
          ancestor = depObjectAncestor;
        }
      });
      if (ancestor) {
        ancestors.add(ancestor);
      }
    }
    springBoneOrder.push(springBone);
    springBonesDone.add(springBone);
  }
  _relevantChildrenUpdated(object) {
    var _a, _b;
    if (((_b = (_a = this._objectSpringBonesMap.get(object)) == null ? void 0 : _a.size) != null ? _b : 0) > 0) {
      return true;
    }
    object.updateWorldMatrix(false, false);
    return false;
  }
};
var EXTENSION_NAME_EXTENDED_COLLIDER = "VRMC_springBone_extended_collider";
var POSSIBLE_SPEC_VERSIONS8 = /* @__PURE__ */ new Set(["1.0", "1.0-beta"]);
var POSSIBLE_SPEC_VERSIONS_EXTENDED_COLLIDERS = /* @__PURE__ */ new Set(["1.0"]);
var vrmBindingVRMSpringBoneLoaderPlugin = class vrmClassVRMSpringBoneLoaderPlugin2 {
  get name() {
    return vrmClassVRMSpringBoneLoaderPlugin2.EXTENSION_NAME;
  }
  constructor(parser, options) {
    var _a;
    this.parser = parser;
    this.jointHelperRoot = options == null ? void 0 : options.jointHelperRoot;
    this.colliderHelperRoot = options == null ? void 0 : options.colliderHelperRoot;
    this.useExtendedColliders = (_a = options == null ? void 0 : options.useExtendedColliders) != null ? _a : true;
  }
  afterRoot(gltf) {
    return __async7(this, null, function* () {
      gltf.userData.vrmSpringBoneManager = yield this._import(gltf);
    });
  }
  /**
   * Import spring bones from a GLTF and return a {@link VRMSpringBoneManager}.
   * It might return `null` instead when it does not need to be created or something go wrong.
   *
   * @param gltf A parsed result of GLTF taken from GLTFLoader
   */
  _import(gltf) {
    return __async7(this, null, function* () {
      const v1Result = yield this._v1Import(gltf);
      if (v1Result != null) {
        return v1Result;
      }
      const v0Result = yield this._v0Import(gltf);
      if (v0Result != null) {
        return v0Result;
      }
      return null;
    });
  }
  _v1Import(gltf) {
    return __async7(this, null, function* () {
      var _a, _b, _c, _d, _e;
      const json = gltf.parser.json;
      const isSpringBoneUsed = ((_a = json.extensionsUsed) == null ? void 0 : _a.indexOf(vrmClassVRMSpringBoneLoaderPlugin2.EXTENSION_NAME)) !== -1;
      if (!isSpringBoneUsed) {
        return null;
      }
      const manager = new VRMSpringBoneManager$1();
      const threeNodes = yield gltf.parser.getDependencies("node");
      const extension = (_b = json.extensions) == null ? void 0 : _b[vrmClassVRMSpringBoneLoaderPlugin2.EXTENSION_NAME];
      if (!extension) {
        return null;
      }
      const specVersion = extension.specVersion;
      if (!POSSIBLE_SPEC_VERSIONS8.has(specVersion)) {
        console.warn(
          `VRMSpringBoneLoaderPlugin: Unknown ${vrmClassVRMSpringBoneLoaderPlugin2.EXTENSION_NAME} specVersion "${specVersion}"`
        );
        return null;
      }
      const colliders = (_c = extension.colliders) == null ? void 0 : _c.map((schemaCollider, iCollider) => {
        var _a2, _b2, _c2, _d2, _e2, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o;
        const node = threeNodes[schemaCollider.node];
        if (node == null) {
          console.warn(
            `VRMSpringBoneLoaderPlugin: The collider #${iCollider} attempted to reference a node #${schemaCollider.node} but not found. Skipping the collider`
          );
          return null;
        }
        const schemaShape = schemaCollider.shape;
        const schemaExCollider = (_a2 = schemaCollider.extensions) == null ? void 0 : _a2[EXTENSION_NAME_EXTENDED_COLLIDER];
        if (this.useExtendedColliders && schemaExCollider != null) {
          const specVersionExCollider = schemaExCollider.specVersion;
          if (!POSSIBLE_SPEC_VERSIONS_EXTENDED_COLLIDERS.has(specVersionExCollider)) {
            console.warn(
              `VRMSpringBoneLoaderPlugin: Unknown ${EXTENSION_NAME_EXTENDED_COLLIDER} specVersion "${specVersionExCollider}". Fallbacking to the ${vrmClassVRMSpringBoneLoaderPlugin2.EXTENSION_NAME} definition`
            );
          } else {
            const schemaExShape = schemaExCollider.shape;
            if (schemaExShape.sphere) {
              return this._importSphereCollider(node, {
                offset: new THREE142.Vector3().fromArray((_b2 = schemaExShape.sphere.offset) != null ? _b2 : [0, 0, 0]),
                radius: (_c2 = schemaExShape.sphere.radius) != null ? _c2 : 0,
                inside: (_d2 = schemaExShape.sphere.inside) != null ? _d2 : false
              });
            } else if (schemaExShape.capsule) {
              return this._importCapsuleCollider(node, {
                offset: new THREE142.Vector3().fromArray((_e2 = schemaExShape.capsule.offset) != null ? _e2 : [0, 0, 0]),
                radius: (_f = schemaExShape.capsule.radius) != null ? _f : 0,
                tail: new THREE142.Vector3().fromArray((_g = schemaExShape.capsule.tail) != null ? _g : [0, 0, 0]),
                inside: (_h = schemaExShape.capsule.inside) != null ? _h : false
              });
            } else if (schemaExShape.plane) {
              return this._importPlaneCollider(node, {
                offset: new THREE142.Vector3().fromArray((_i = schemaExShape.plane.offset) != null ? _i : [0, 0, 0]),
                normal: new THREE142.Vector3().fromArray((_j = schemaExShape.plane.normal) != null ? _j : [0, 0, 1])
              });
            }
          }
        }
        if (schemaShape.sphere) {
          return this._importSphereCollider(node, {
            offset: new THREE142.Vector3().fromArray((_k = schemaShape.sphere.offset) != null ? _k : [0, 0, 0]),
            radius: (_l = schemaShape.sphere.radius) != null ? _l : 0,
            inside: false
          });
        } else if (schemaShape.capsule) {
          return this._importCapsuleCollider(node, {
            offset: new THREE142.Vector3().fromArray((_m = schemaShape.capsule.offset) != null ? _m : [0, 0, 0]),
            radius: (_n = schemaShape.capsule.radius) != null ? _n : 0,
            tail: new THREE142.Vector3().fromArray((_o = schemaShape.capsule.tail) != null ? _o : [0, 0, 0]),
            inside: false
          });
        }
        console.warn(`VRMSpringBoneLoaderPlugin: The collider #${iCollider} has no valid shape. Skipping the collider`);
      });
      const colliderGroups = (_d = extension.colliderGroups) == null ? void 0 : _d.map(
        (schemaColliderGroup, iColliderGroup) => {
          var _a2;
          const cols = ((_a2 = schemaColliderGroup.colliders) != null ? _a2 : []).map((iCollider) => {
            const col = colliders == null ? void 0 : colliders[iCollider];
            if (col == null) {
              console.warn(
                `VRMSpringBoneLoaderPlugin: The collider group #${iColliderGroup} attempted to reference a collider #${iCollider} but not found. Skipping the collider`
              );
              return null;
            }
            return col;
          }).filter((col) => col != null);
          return {
            colliders: cols,
            name: schemaColliderGroup.name
          };
        }
      );
      (_e = extension.springs) == null ? void 0 : _e.forEach((schemaSpring, iSpring) => {
        var _a2;
        const schemaJoints = schemaSpring.joints;
        const colliderGroupsForSpring = (_a2 = schemaSpring.colliderGroups) == null ? void 0 : _a2.map((iColliderGroup) => {
          const group = colliderGroups == null ? void 0 : colliderGroups[iColliderGroup];
          if (group == null) {
            console.warn(
              `VRMSpringBoneLoaderPlugin: The spring #${iSpring} attempted to reference a collider group #${iColliderGroup} but not found. Skipping the collider group`
            );
            return null;
          }
          return group;
        }).filter((group) => group != null);
        const center = schemaSpring.center != null ? threeNodes[schemaSpring.center] : void 0;
        let prevSchemaJoint;
        schemaJoints.forEach((schemaJoint) => {
          if (prevSchemaJoint) {
            const nodeIndex = prevSchemaJoint.node;
            const node = threeNodes[nodeIndex];
            const childIndex = schemaJoint.node;
            const child = threeNodes[childIndex];
            const setting = {
              hitRadius: prevSchemaJoint.hitRadius,
              dragForce: prevSchemaJoint.dragForce,
              gravityPower: prevSchemaJoint.gravityPower,
              stiffness: prevSchemaJoint.stiffness,
              gravityDir: prevSchemaJoint.gravityDir != null ? new THREE142.Vector3().fromArray(prevSchemaJoint.gravityDir) : void 0
            };
            const joint = this._importJoint(node, child, setting, colliderGroupsForSpring);
            if (center) {
              joint.center = center;
            }
            manager.addJoint(joint);
          }
          prevSchemaJoint = schemaJoint;
        });
      });
      manager.setInitState();
      return manager;
    });
  }
  _v0Import(gltf) {
    return __async7(this, null, function* () {
      var _a, _b, _c;
      const json = gltf.parser.json;
      const isVRMUsed = ((_a = json.extensionsUsed) == null ? void 0 : _a.indexOf("VRM")) !== -1;
      if (!isVRMUsed) {
        return null;
      }
      const extension = (_b = json.extensions) == null ? void 0 : _b["VRM"];
      const schemaSecondaryAnimation = extension == null ? void 0 : extension.secondaryAnimation;
      if (!schemaSecondaryAnimation) {
        return null;
      }
      const schemaBoneGroups = schemaSecondaryAnimation == null ? void 0 : schemaSecondaryAnimation.boneGroups;
      if (!schemaBoneGroups) {
        return null;
      }
      const manager = new VRMSpringBoneManager$1();
      const threeNodes = yield gltf.parser.getDependencies("node");
      const colliderGroups = (_c = schemaSecondaryAnimation.colliderGroups) == null ? void 0 : _c.map(
        (schemaColliderGroup, iColliderGroup) => {
          var _a2;
          const node = threeNodes[schemaColliderGroup.node];
          if (node == null) {
            console.warn(
              `VRMSpringBoneLoaderPlugin: The collider group #${iColliderGroup} attempted to reference a node #${schemaColliderGroup.node} but not found. Skipping the collider group`
            );
            return null;
          }
          const colliders = ((_a2 = schemaColliderGroup.colliders) != null ? _a2 : []).map((schemaCollider, iCollider) => {
            var _a3, _b2, _c2;
            const offset = new THREE142.Vector3(0, 0, 0);
            if (schemaCollider.offset) {
              offset.set(
                (_a3 = schemaCollider.offset.x) != null ? _a3 : 0,
                (_b2 = schemaCollider.offset.y) != null ? _b2 : 0,
                schemaCollider.offset.z ? -schemaCollider.offset.z : 0
                // z is opposite in VRM0.0
              );
            }
            return this._importSphereCollider(node, {
              offset,
              radius: (_c2 = schemaCollider.radius) != null ? _c2 : 0,
              inside: false
            });
          });
          return { colliders };
        }
      );
      schemaBoneGroups == null ? void 0 : schemaBoneGroups.forEach((schemaBoneGroup, iBoneGroup) => {
        const rootIndices = schemaBoneGroup.bones;
        if (!rootIndices) {
          return;
        }
        rootIndices.forEach((rootIndex) => {
          var _a2, _b2, _c2, _d;
          const root = threeNodes[rootIndex];
          if (root == null) {
            console.warn(
              `VRMSpringBoneLoaderPlugin: The spring bone group #${iBoneGroup} attempted to reference a node #${rootIndex} but not found. Skipping the node`
            );
            return;
          }
          const gravityDir = new THREE142.Vector3();
          if (schemaBoneGroup.gravityDir) {
            gravityDir.set(
              (_a2 = schemaBoneGroup.gravityDir.x) != null ? _a2 : 0,
              (_b2 = schemaBoneGroup.gravityDir.y) != null ? _b2 : 0,
              (_c2 = schemaBoneGroup.gravityDir.z) != null ? _c2 : 0
            );
          } else {
            gravityDir.set(0, -1, 0);
          }
          const center = schemaBoneGroup.center != null ? threeNodes[schemaBoneGroup.center] : void 0;
          const setting = {
            hitRadius: schemaBoneGroup.hitRadius,
            dragForce: schemaBoneGroup.dragForce,
            gravityPower: schemaBoneGroup.gravityPower,
            stiffness: schemaBoneGroup.stiffiness,
            gravityDir
          };
          const colliderGroupsForSpring = (_d = schemaBoneGroup.colliderGroups) == null ? void 0 : _d.map((iColliderGroup) => {
            const group = colliderGroups == null ? void 0 : colliderGroups[iColliderGroup];
            if (group == null) {
              console.warn(
                `VRMSpringBoneLoaderPlugin: The spring #${iBoneGroup} attempted to reference a collider group #${iColliderGroup} but not found. Skipping the collider group`
              );
              return null;
            }
            return group;
          }).filter((group) => group != null);
          root.traverse((node) => {
            var _a3;
            const child = (_a3 = node.children[0]) != null ? _a3 : null;
            const joint = this._importJoint(node, child, setting, colliderGroupsForSpring);
            if (center) {
              joint.center = center;
            }
            manager.addJoint(joint);
          });
        });
      });
      gltf.scene.updateMatrixWorld();
      manager.setInitState();
      return manager;
    });
  }
  _importJoint(node, child, setting, colliderGroupsForSpring) {
    const springBone = new VRMSpringBoneJoint$1(node, child, setting, colliderGroupsForSpring);
    if (this.jointHelperRoot) {
      const helper = new VRMSpringBoneJointHelper(springBone);
      this.jointHelperRoot.add(helper);
      helper.renderOrder = this.jointHelperRoot.renderOrder;
    }
    return springBone;
  }
  _importSphereCollider(destination, params) {
    const shape = new VRMSpringBoneColliderShapeSphere(params);
    const collider = new VRMSpringBoneCollider$1(shape);
    destination.add(collider);
    if (this.colliderHelperRoot) {
      const helper = new VRMSpringBoneColliderHelper(collider);
      this.colliderHelperRoot.add(helper);
      helper.renderOrder = this.colliderHelperRoot.renderOrder;
    }
    return collider;
  }
  _importCapsuleCollider(destination, params) {
    const shape = new VRMSpringBoneColliderShapeCapsule(params);
    const collider = new VRMSpringBoneCollider$1(shape);
    destination.add(collider);
    if (this.colliderHelperRoot) {
      const helper = new VRMSpringBoneColliderHelper(collider);
      this.colliderHelperRoot.add(helper);
      helper.renderOrder = this.colliderHelperRoot.renderOrder;
    }
    return collider;
  }
  _importPlaneCollider(destination, params) {
    const shape = new VRMSpringBoneColliderShapePlane(params);
    const collider = new VRMSpringBoneCollider$1(shape);
    destination.add(collider);
    if (this.colliderHelperRoot) {
      const helper = new VRMSpringBoneColliderHelper(collider);
      this.colliderHelperRoot.add(helper);
      helper.renderOrder = this.colliderHelperRoot.renderOrder;
    }
    return collider;
  }
};
Object.defineProperty(vrmBindingVRMSpringBoneLoaderPlugin, "name", { value: "_VRMSpringBoneLoaderPlugin2", configurable: true });
vrmBindingVRMSpringBoneLoaderPlugin.EXTENSION_NAME = "VRMC_springBone";
var VRMSpringBoneLoaderPlugin = vrmBindingVRMSpringBoneLoaderPlugin;

// src/VRMLoaderPlugin.ts
var VRMLoaderPlugin = class {
  get name() {
    return "VRMLoaderPlugin";
  }
  constructor(parser, options) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    this.parser = parser;
    const helperRoot = options == null ? void 0 : options.helperRoot;
    const autoUpdateHumanBones = options == null ? void 0 : options.autoUpdateHumanBones;
    this.expressionPlugin = (_a = options == null ? void 0 : options.expressionPlugin) != null ? _a : new VRMExpressionLoaderPlugin(parser);
    this.firstPersonPlugin = (_b = options == null ? void 0 : options.firstPersonPlugin) != null ? _b : new VRMFirstPersonLoaderPlugin(parser);
    this.humanoidPlugin = (_c = options == null ? void 0 : options.humanoidPlugin) != null ? _c : new VRMHumanoidLoaderPlugin(parser, {
      helperRoot,
      autoUpdateHumanBones
    });
    this.lookAtPlugin = (_d = options == null ? void 0 : options.lookAtPlugin) != null ? _d : new VRMLookAtLoaderPlugin(parser, { helperRoot });
    this.metaPlugin = (_e = options == null ? void 0 : options.metaPlugin) != null ? _e : new VRMMetaLoaderPlugin(parser);
    this.mtoonMaterialPlugin = (_f = options == null ? void 0 : options.mtoonMaterialPlugin) != null ? _f : new MToonMaterialLoaderPlugin(parser);
    this.materialsHDREmissiveMultiplierPlugin = (_g = options == null ? void 0 : options.materialsHDREmissiveMultiplierPlugin) != null ? _g : new VRMMaterialsHDREmissiveMultiplierLoaderPlugin(parser);
    this.materialsV0CompatPlugin = (_h = options == null ? void 0 : options.materialsV0CompatPlugin) != null ? _h : new VRMMaterialsV0CompatPlugin(parser);
    this.springBonePlugin = (_i = options == null ? void 0 : options.springBonePlugin) != null ? _i : new VRMSpringBoneLoaderPlugin(parser, {
      colliderHelperRoot: helperRoot,
      jointHelperRoot: helperRoot
    });
    this.nodeConstraintPlugin = (_j = options == null ? void 0 : options.nodeConstraintPlugin) != null ? _j : new VRMNodeConstraintLoaderPlugin(parser, { helperRoot });
  }
  beforeRoot() {
    return __async(this, null, function* () {
      yield this.materialsV0CompatPlugin.beforeRoot();
      yield this.mtoonMaterialPlugin.beforeRoot();
    });
  }
  loadMesh(meshIndex) {
    return __async(this, null, function* () {
      return yield this.mtoonMaterialPlugin.loadMesh(meshIndex);
    });
  }
  getMaterialType(materialIndex) {
    const mtoonType = this.mtoonMaterialPlugin.getMaterialType(materialIndex);
    if (mtoonType != null) {
      return mtoonType;
    }
    return null;
  }
  extendMaterialParams(materialIndex, materialParams) {
    return __async(this, null, function* () {
      yield this.materialsHDREmissiveMultiplierPlugin.extendMaterialParams(materialIndex, materialParams);
      yield this.mtoonMaterialPlugin.extendMaterialParams(materialIndex, materialParams);
    });
  }
  afterRoot(gltf) {
    return __async(this, null, function* () {
      yield this.metaPlugin.afterRoot(gltf);
      yield this.humanoidPlugin.afterRoot(gltf);
      yield this.expressionPlugin.afterRoot(gltf);
      yield this.lookAtPlugin.afterRoot(gltf);
      yield this.firstPersonPlugin.afterRoot(gltf);
      yield this.springBonePlugin.afterRoot(gltf);
      yield this.nodeConstraintPlugin.afterRoot(gltf);
      yield this.mtoonMaterialPlugin.afterRoot(gltf);
      const meta = gltf.userData.vrmMeta;
      const humanoid = gltf.userData.vrmHumanoid;
      if (meta && humanoid) {
        const vrm = new VRM({
          scene: gltf.scene,
          expressionManager: gltf.userData.vrmExpressionManager,
          firstPerson: gltf.userData.vrmFirstPerson,
          humanoid,
          lookAt: gltf.userData.vrmLookAt,
          meta,
          materials: gltf.userData.vrmMToonMaterials,
          springBoneManager: gltf.userData.vrmSpringBoneManager,
          nodeConstraintManager: gltf.userData.vrmNodeConstraintManager
        });
        gltf.userData.vrm = vrm;
      }
    });
  }
};

// src/VRMUtils/combineMorphs.ts
const THREE21 = await importShared('three');

function collectMeshes(scene) {
  const meshes = /* @__PURE__ */ new Set();
  scene.traverse((obj) => {
    if (!obj.isMesh) {
      return;
    }
    const mesh = obj;
    meshes.add(mesh);
  });
  return meshes;
}
function combineMorph(positionAttributes, binds, morphTargetsRelative) {
  if (binds.size === 1) {
    const bind = binds.values().next().value;
    if (bind.weight === 1) {
      return positionAttributes[bind.index];
    }
  }
  const newArray = new Float32Array(positionAttributes[0].count * 3);
  let weightSum = 0;
  if (morphTargetsRelative) {
    weightSum = 1;
  } else {
    for (const bind of binds) {
      weightSum += bind.weight;
    }
  }
  for (const bind of binds) {
    const src = positionAttributes[bind.index];
    const weight = bind.weight / weightSum;
    for (let i = 0; i < src.count; i++) {
      newArray[i * 3 + 0] += src.getX(i) * weight;
      newArray[i * 3 + 1] += src.getY(i) * weight;
      newArray[i * 3 + 2] += src.getZ(i) * weight;
    }
  }
  const newAttribute = new THREE21.BufferAttribute(newArray, 3);
  return newAttribute;
}
function combineMorphs(vrm) {
  var _a;
  const meshes = collectMeshes(vrm.scene);
  const meshNameBindSetMapMap = /* @__PURE__ */ new Map();
  const expressionMap = (_a = vrm.expressionManager) == null ? void 0 : _a.expressionMap;
  if (expressionMap != null) {
    for (const [expressionName, expression] of Object.entries(expressionMap)) {
      const bindsToDeleteSet = /* @__PURE__ */ new Set();
      for (const bind of expression.binds) {
        if (bind instanceof VRMExpressionMorphTargetBind) {
          if (bind.weight !== 0) {
            for (const mesh of bind.primitives) {
              let nameBindSetMap = meshNameBindSetMapMap.get(mesh);
              if (nameBindSetMap == null) {
                nameBindSetMap = /* @__PURE__ */ new Map();
                meshNameBindSetMapMap.set(mesh, nameBindSetMap);
              }
              let bindSet = nameBindSetMap.get(expressionName);
              if (bindSet == null) {
                bindSet = /* @__PURE__ */ new Set();
                nameBindSetMap.set(expressionName, bindSet);
              }
              bindSet.add(bind);
            }
          }
          bindsToDeleteSet.add(bind);
        }
      }
      for (const bind of bindsToDeleteSet) {
        expression.deleteBind(bind);
      }
    }
  }
  for (const mesh of meshes) {
    const nameBindSetMap = meshNameBindSetMapMap.get(mesh);
    if (nameBindSetMap == null) {
      continue;
    }
    const originalMorphAttributes = mesh.geometry.morphAttributes;
    mesh.geometry.morphAttributes = {};
    const geometry = mesh.geometry.clone();
    mesh.geometry = geometry;
    const morphTargetsRelative = geometry.morphTargetsRelative;
    const hasPMorph = originalMorphAttributes.position != null;
    const hasNMorph = originalMorphAttributes.normal != null;
    const morphAttributes = {};
    const morphTargetDictionary = {};
    const morphTargetInfluences = [];
    if (hasPMorph || hasNMorph) {
      if (hasPMorph) {
        morphAttributes.position = [];
      }
      if (hasNMorph) {
        morphAttributes.normal = [];
      }
      let i = 0;
      for (const [name, bindSet] of nameBindSetMap) {
        if (hasPMorph) {
          morphAttributes.position[i] = combineMorph(originalMorphAttributes.position, bindSet, morphTargetsRelative);
        }
        if (hasNMorph) {
          morphAttributes.normal[i] = combineMorph(originalMorphAttributes.normal, bindSet, morphTargetsRelative);
        }
        expressionMap == null ? void 0 : expressionMap[name].addBind(
          new VRMExpressionMorphTargetBind({
            index: i,
            weight: 1,
            primitives: [mesh]
          })
        );
        morphTargetDictionary[name] = i;
        morphTargetInfluences.push(0);
        i++;
      }
    }
    geometry.morphAttributes = morphAttributes;
    mesh.morphTargetDictionary = morphTargetDictionary;
    mesh.morphTargetInfluences = morphTargetInfluences;
  }
}

// src/VRMUtils/combineSkeletons.ts
const THREE27 = await importShared('three');


// src/utils/attributeGetComponentCompat.ts
const THREE25 = await importShared('three');

function attributeGetComponentCompat(attribute, index, component) {
  if (attribute.getComponent) {
    return attribute.getComponent(index, component);
  } else {
    let value = attribute.array[index * attribute.itemSize + component];
    if (attribute.normalized) {
      value = THREE25.MathUtils.denormalize(value, attribute.array);
    }
    return value;
  }
}

// src/utils/attributeSetComponentCompat.ts
const THREE26 = await importShared('three');

function attributeSetComponentCompat(attribute, index, component, value) {
  if (attribute.setComponent) {
    attribute.setComponent(index, component, value);
  } else {
    if (attribute.normalized) {
      value = THREE26.MathUtils.normalize(value, attribute.array);
    }
    attribute.array[index * attribute.itemSize + component] = value;
  }
}

// src/VRMUtils/combineSkeletons.ts
function combineSkeletons(root) {
  var _a;
  const skinnedMeshes = collectSkinnedMeshes(root);
  const geometries = /* @__PURE__ */ new Set();
  for (const mesh of skinnedMeshes) {
    if (geometries.has(mesh.geometry)) {
      mesh.geometry = shallowCloneBufferGeometry(mesh.geometry);
    }
    geometries.add(mesh.geometry);
  }
  const attributeUsedIndexSetMap = /* @__PURE__ */ new Map();
  for (const geometry of geometries) {
    const skinIndexAttr = geometry.getAttribute("skinIndex");
    const skinIndexMap = (_a = attributeUsedIndexSetMap.get(skinIndexAttr)) != null ? _a : /* @__PURE__ */ new Map();
    attributeUsedIndexSetMap.set(skinIndexAttr, skinIndexMap);
    const skinWeightAttr = geometry.getAttribute("skinWeight");
    const usedIndicesSet = listUsedIndices(skinIndexAttr, skinWeightAttr);
    skinIndexMap.set(skinWeightAttr, usedIndicesSet);
  }
  const meshBoneInverseMapMap = /* @__PURE__ */ new Map();
  for (const mesh of skinnedMeshes) {
    const boneInverseMap = listUsedBones(mesh, attributeUsedIndexSetMap);
    meshBoneInverseMapMap.set(mesh, boneInverseMap);
  }
  const groups = [];
  for (const [mesh, boneInverseMap] of meshBoneInverseMapMap) {
    let foundMergeableGroup = false;
    for (const candidate of groups) {
      const isMergeable = boneInverseMapIsMergeable(boneInverseMap, candidate.boneInverseMap);
      if (isMergeable) {
        foundMergeableGroup = true;
        candidate.meshes.add(mesh);
        for (const [bone, boneInverse] of boneInverseMap) {
          candidate.boneInverseMap.set(bone, boneInverse);
        }
        break;
      }
    }
    if (!foundMergeableGroup) {
      groups.push({ boneInverseMap, meshes: /* @__PURE__ */ new Set([mesh]) });
    }
  }
  const cache = /* @__PURE__ */ new Map();
  const skinIndexDispatcher = new ObjectIndexDispatcher();
  const skeletonDispatcher = new ObjectIndexDispatcher();
  const boneDispatcher = new ObjectIndexDispatcher();
  for (const group of groups) {
    const { boneInverseMap, meshes } = group;
    const newBones = Array.from(boneInverseMap.keys());
    const newBoneInverses = Array.from(boneInverseMap.values());
    const newSkeleton = new THREE27.Skeleton(newBones, newBoneInverses);
    const skeletonKey = skeletonDispatcher.getOrCreate(newSkeleton);
    for (const mesh of meshes) {
      const skinIndexAttr = mesh.geometry.getAttribute("skinIndex");
      const skinIndexKey = skinIndexDispatcher.getOrCreate(skinIndexAttr);
      const bones = mesh.skeleton.bones;
      const bonesKey = bones.map((bone) => boneDispatcher.getOrCreate(bone)).join(",");
      const key = `${skinIndexKey};${skeletonKey};${bonesKey}`;
      let newSkinIndexAttr = cache.get(key);
      if (newSkinIndexAttr == null) {
        newSkinIndexAttr = skinIndexAttr.clone();
        remapSkinIndexAttribute(newSkinIndexAttr, bones, newBones);
        cache.set(key, newSkinIndexAttr);
      }
      mesh.geometry.setAttribute("skinIndex", newSkinIndexAttr);
    }
    for (const mesh of meshes) {
      mesh.bind(newSkeleton, new THREE27.Matrix4());
    }
  }
}
function collectSkinnedMeshes(scene) {
  const skinnedMeshes = /* @__PURE__ */ new Set();
  scene.traverse((obj) => {
    if (!obj.isSkinnedMesh) {
      return;
    }
    const skinnedMesh = obj;
    skinnedMeshes.add(skinnedMesh);
  });
  return skinnedMeshes;
}
function listUsedIndices(skinIndexAttr, skinWeightAttr) {
  const usedIndices = /* @__PURE__ */ new Set();
  for (let i = 0; i < skinIndexAttr.count; i++) {
    for (let j = 0; j < skinIndexAttr.itemSize; j++) {
      const index = attributeGetComponentCompat(skinIndexAttr, i, j);
      const weight = attributeGetComponentCompat(skinWeightAttr, i, j);
      if (weight !== 0) {
        usedIndices.add(index);
      }
    }
  }
  return usedIndices;
}
function listUsedBones(mesh, attributeUsedIndexSetMap) {
  const boneInverseMap = /* @__PURE__ */ new Map();
  const skeleton = mesh.skeleton;
  const geometry = mesh.geometry;
  const skinIndexAttr = geometry.getAttribute("skinIndex");
  const skinWeightAttr = geometry.getAttribute("skinWeight");
  const skinIndexMap = attributeUsedIndexSetMap.get(skinIndexAttr);
  const usedIndicesSet = skinIndexMap == null ? void 0 : skinIndexMap.get(skinWeightAttr);
  if (!usedIndicesSet) {
    throw new Error(
      "Unreachable. attributeUsedIndexSetMap does not know the skin index attribute or the skin weight attribute."
    );
  }
  for (const index of usedIndicesSet) {
    boneInverseMap.set(skeleton.bones[index], skeleton.boneInverses[index]);
  }
  return boneInverseMap;
}
function boneInverseMapIsMergeable(toCheck, candidate) {
  for (const [bone, boneInverse] of toCheck.entries()) {
    const candidateBoneInverse = candidate.get(bone);
    if (candidateBoneInverse != null) {
      if (!matrixEquals(boneInverse, candidateBoneInverse)) {
        return false;
      }
    }
  }
  return true;
}
function remapSkinIndexAttribute(attribute, oldBones, newBones) {
  const boneOldIndexMap = /* @__PURE__ */ new Map();
  for (const bone of oldBones) {
    boneOldIndexMap.set(bone, boneOldIndexMap.size);
  }
  const oldToNew = /* @__PURE__ */ new Map();
  for (const [i, bone] of newBones.entries()) {
    const oldIndex = boneOldIndexMap.get(bone);
    oldToNew.set(oldIndex, i);
  }
  for (let i = 0; i < attribute.count; i++) {
    for (let j = 0; j < attribute.itemSize; j++) {
      const oldIndex = attributeGetComponentCompat(attribute, i, j);
      const newIndex = oldToNew.get(oldIndex);
      attributeSetComponentCompat(attribute, i, j, newIndex);
    }
  }
  attribute.needsUpdate = true;
}
function matrixEquals(a, b, tolerance) {
  tolerance = tolerance || 1e-4;
  if (a.elements.length != b.elements.length) {
    return false;
  }
  for (let i = 0, il = a.elements.length; i < il; i++) {
    const delta = Math.abs(a.elements[i] - b.elements[i]);
    if (delta > tolerance) {
      return false;
    }
  }
  return true;
}
var ObjectIndexDispatcher = class {
  constructor() {
    this._objectIndexMap = /* @__PURE__ */ new Map();
    this._index = 0;
  }
  get(obj) {
    return this._objectIndexMap.get(obj);
  }
  getOrCreate(obj) {
    let index = this._objectIndexMap.get(obj);
    if (index == null) {
      index = this._index;
      this._objectIndexMap.set(obj, index);
      this._index++;
    }
    return index;
  }
};
function shallowCloneBufferGeometry(geometry) {
  var _a, _b, _c, _d;
  const clone = new THREE27.BufferGeometry();
  clone.name = geometry.name;
  clone.setIndex(geometry.index);
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    clone.setAttribute(name, attribute);
  }
  for (const [key, morphAttributes] of Object.entries(geometry.morphAttributes)) {
    const attributeName = key;
    clone.morphAttributes[attributeName] = morphAttributes.concat();
  }
  clone.morphTargetsRelative = geometry.morphTargetsRelative;
  clone.groups = [];
  for (const group of geometry.groups) {
    clone.addGroup(group.start, group.count, group.materialIndex);
  }
  clone.boundingSphere = (_b = (_a = geometry.boundingSphere) == null ? void 0 : _a.clone()) != null ? _b : null;
  clone.boundingBox = (_d = (_c = geometry.boundingBox) == null ? void 0 : _c.clone()) != null ? _d : null;
  clone.drawRange.start = geometry.drawRange.start;
  clone.drawRange.count = geometry.drawRange.count;
  clone.userData = geometry.userData;
  return clone;
}

// src/VRMUtils/deepDispose.ts
function disposeMaterial(material) {
  Object.values(material).forEach((value) => {
    if (value == null ? void 0 : value.isTexture) {
      const texture = value;
      texture.dispose();
    }
  });
  if (material.isShaderMaterial) {
    const uniforms = material.uniforms;
    if (uniforms) {
      Object.values(uniforms).forEach((uniform) => {
        const value = uniform.value;
        if (value == null ? void 0 : value.isTexture) {
          const texture = value;
          texture.dispose();
        }
      });
    }
  }
  material.dispose();
}
function dispose(object3D) {
  const geometry = object3D.geometry;
  if (geometry) {
    geometry.dispose();
  }
  const skeleton = object3D.skeleton;
  if (skeleton) {
    skeleton.dispose();
  }
  const material = object3D.material;
  if (material) {
    if (Array.isArray(material)) {
      material.forEach((material2) => disposeMaterial(material2));
    } else if (material) {
      disposeMaterial(material);
    }
  }
}
function deepDispose(object3D) {
  object3D.traverse(dispose);
}

// src/VRMUtils/removeUnnecessaryJoints.ts
const THREE28 = await importShared('three');

function removeUnnecessaryJoints(root, options) {
  var _a, _b;
  console.warn(
    "VRMUtils.removeUnnecessaryJoints: removeUnnecessaryJoints is deprecated. Use combineSkeletons instead. combineSkeletons contributes more to the performance improvement. This function will be removed in the next major version."
  );
  const experimentalSameBoneCounts = (_a = options == null ? void 0 : options.experimentalSameBoneCounts) != null ? _a : false;
  const skinnedMeshes = [];
  root.traverse((obj) => {
    if (obj.type !== "SkinnedMesh") {
      return;
    }
    skinnedMeshes.push(obj);
  });
  const attributeToBoneIndexMapMap = /* @__PURE__ */ new Map();
  let maxBones = 0;
  for (const mesh of skinnedMeshes) {
    const geometry = mesh.geometry;
    const attribute = geometry.getAttribute("skinIndex");
    if (attributeToBoneIndexMapMap.has(attribute)) {
      continue;
    }
    const oldToNew = /* @__PURE__ */ new Map();
    const newToOld = /* @__PURE__ */ new Map();
    for (let i = 0; i < attribute.count; i++) {
      for (let j = 0; j < attribute.itemSize; j++) {
        const oldIndex = attributeGetComponentCompat(attribute, i, j);
        let newIndex = oldToNew.get(oldIndex);
        if (newIndex == null) {
          newIndex = oldToNew.size;
          oldToNew.set(oldIndex, newIndex);
          newToOld.set(newIndex, oldIndex);
        }
        attributeSetComponentCompat(attribute, i, j, newIndex);
      }
    }
    attribute.needsUpdate = true;
    attributeToBoneIndexMapMap.set(attribute, newToOld);
    maxBones = Math.max(maxBones, oldToNew.size);
  }
  for (const mesh of skinnedMeshes) {
    const geometry = mesh.geometry;
    const attribute = geometry.getAttribute("skinIndex");
    const newToOld = attributeToBoneIndexMapMap.get(attribute);
    const bones = [];
    const boneInverses = [];
    const nBones = experimentalSameBoneCounts ? maxBones : newToOld.size;
    for (let newIndex = 0; newIndex < nBones; newIndex++) {
      const oldIndex = (_b = newToOld.get(newIndex)) != null ? _b : 0;
      bones.push(mesh.skeleton.bones[oldIndex]);
      boneInverses.push(mesh.skeleton.boneInverses[oldIndex]);
    }
    const skeleton = new THREE28.Skeleton(bones, boneInverses);
    mesh.bind(skeleton, new THREE28.Matrix4());
  }
}

// src/VRMUtils/removeUnnecessaryVertices.ts
const THREE29 = await importShared('three');

const {BufferAttribute:BufferAttribute9} = await importShared('three');

function checkIsVertexUsed(attributes, originalIndex) {
  const vertexCount = attributes.position.count;
  const isVertexUsed = new Array(vertexCount);
  let verticesUsed = 0;
  const originalIndexArray = originalIndex.array;
  for (let i = 0; i < originalIndexArray.length; i++) {
    const index = originalIndexArray[i];
    if (!isVertexUsed[index]) {
      isVertexUsed[index] = true;
      verticesUsed++;
    }
  }
  return { isVertexUsed, vertexCount, verticesUsed };
}
function buildIndexMapsFromIsVertexUsed(isVertexUsed) {
  const originalIndexNewIndexMap = [];
  const newIndexOriginalIndexMap = [];
  let indexHead = 0;
  for (let i = 0; i < isVertexUsed.length; i++) {
    if (isVertexUsed[i]) {
      const newIndex = indexHead++;
      originalIndexNewIndexMap[i] = newIndex;
      newIndexOriginalIndexMap[newIndex] = i;
    }
  }
  return { originalIndexNewIndexMap, newIndexOriginalIndexMap };
}
function copyGeometryProperties(source, target) {
  var _a, _b, _c, _d;
  target.name = source.name;
  target.morphTargetsRelative = source.morphTargetsRelative;
  source.groups.forEach((group) => {
    target.addGroup(group.start, group.count, group.materialIndex);
  });
  target.boundingBox = (_b = (_a = source.boundingBox) == null ? void 0 : _a.clone()) != null ? _b : null;
  target.boundingSphere = (_d = (_c = source.boundingSphere) == null ? void 0 : _c.clone()) != null ? _d : null;
  target.setDrawRange(source.drawRange.start, source.drawRange.count);
  target.userData = source.userData;
}
function reorganizeIndexAttribute(newGeometry, originalIndex, originalIndexNewIndexMap) {
  const originalIndexArray = originalIndex.array;
  const newIndexArray = new originalIndexArray.constructor(originalIndexArray.length);
  for (let i = 0; i < originalIndexArray.length; i++) {
    const index = originalIndexArray[i];
    newIndexArray[i] = originalIndexNewIndexMap[index];
  }
  newGeometry.setIndex(new BufferAttribute9(newIndexArray, originalIndex.itemSize, originalIndex.normalized));
}
function remapAttributeArray(originalArray, newIndexOriginalIndexMap, stride) {
  const ArrayCtor = originalArray.constructor;
  const newArray = new ArrayCtor(newIndexOriginalIndexMap.length * stride);
  let isAllZero = true;
  for (let i = 0; i < newIndexOriginalIndexMap.length; i++) {
    const originalIndex = newIndexOriginalIndexMap[i];
    const srcBase = originalIndex * stride;
    const dstBase = i * stride;
    for (let j = 0; j < stride; j++) {
      const v = originalArray[srcBase + j];
      newArray[dstBase + j] = v;
      isAllZero = isAllZero && v === 0;
    }
  }
  return [newArray, isAllZero];
}
function collectGeometryAttributeGroups(attributes) {
  var _a;
  const interleavedBufferAttributeMap = /* @__PURE__ */ new Map();
  const nonInterleavedAttributes = [];
  for (const [attributeName, originalAttribute] of Object.entries(attributes)) {
    if (originalAttribute.isInterleavedBufferAttribute) {
      const interleavedAttribute = originalAttribute;
      const interleavedBuffer = interleavedAttribute.data;
      const group = (_a = interleavedBufferAttributeMap.get(interleavedBuffer)) != null ? _a : [];
      interleavedBufferAttributeMap.set(interleavedBuffer, group);
      group.push([attributeName, interleavedAttribute]);
    } else {
      const attribute = originalAttribute;
      nonInterleavedAttributes.push([attributeName, attribute]);
    }
  }
  return [interleavedBufferAttributeMap, nonInterleavedAttributes];
}
function reorganizeGeometryAttributes(newGeometry, attributes, newIndexOriginalIndexMap) {
  const [interleavedBufferAttributeMap, nonInterleavedAttributes] = collectGeometryAttributeGroups(attributes);
  for (const [interleavedBuffer, attributesInGroup] of interleavedBufferAttributeMap) {
    const originalInterleavedBufferArray = interleavedBuffer.array;
    const { stride } = interleavedBuffer;
    const [newInterleavedArray] = remapAttributeArray(
      originalInterleavedBufferArray,
      newIndexOriginalIndexMap,
      stride
    );
    const newInterleavedBuffer = new THREE29.InterleavedBuffer(newInterleavedArray, stride);
    newInterleavedBuffer.setUsage(interleavedBuffer.usage);
    for (const [attributeName, originalAttribute] of attributesInGroup) {
      const { itemSize, offset, normalized } = originalAttribute;
      const newAttribute = new THREE29.InterleavedBufferAttribute(newInterleavedBuffer, itemSize, offset, normalized);
      newGeometry.setAttribute(attributeName, newAttribute);
    }
  }
  for (const [attributeName, originalAttribute] of nonInterleavedAttributes) {
    const originalAttributeArray = originalAttribute.array;
    const { itemSize, normalized } = originalAttribute;
    const [newAttributeArray] = remapAttributeArray(originalAttributeArray, newIndexOriginalIndexMap, itemSize);
    newGeometry.setAttribute(attributeName, new BufferAttribute9(newAttributeArray, itemSize, normalized));
  }
}
function collectMorphAttributeGroups(morphAttributes) {
  var _a;
  const interleavedBufferAttributeMap = /* @__PURE__ */ new Map();
  const nonInterleavedAttributes = [];
  for (const [key, attributes] of Object.entries(morphAttributes)) {
    const attributeName = key;
    for (let iMorph = 0; iMorph < attributes.length; iMorph++) {
      const originalAttribute = attributes[iMorph];
      if (originalAttribute.isInterleavedBufferAttribute) {
        const interleavedAttribute = originalAttribute;
        const interleavedBuffer = interleavedAttribute.data;
        const group = (_a = interleavedBufferAttributeMap.get(interleavedBuffer)) != null ? _a : [];
        interleavedBufferAttributeMap.set(interleavedBuffer, group);
        group.push([attributeName, iMorph, interleavedAttribute]);
      } else {
        const attribute = originalAttribute;
        nonInterleavedAttributes.push([attributeName, iMorph, attribute]);
      }
    }
  }
  return [interleavedBufferAttributeMap, nonInterleavedAttributes];
}
function reorganizeMorphAttributes(newGeometry, morphAttributes, newIndexOriginalIndexMap) {
  var _a, _b;
  let allMorphsAreZero = true;
  const [interleavedBufferAttributeMap, nonInterleavedAttributes] = collectMorphAttributeGroups(morphAttributes);
  const newMorphAttributes = {};
  for (const [interleavedBuffer, attributesInGroup] of interleavedBufferAttributeMap) {
    const originalInterleavedBufferArray = interleavedBuffer.array;
    const { stride } = interleavedBuffer;
    const [newInterleavedArray, isAllZero] = remapAttributeArray(
      originalInterleavedBufferArray,
      newIndexOriginalIndexMap,
      stride
    );
    allMorphsAreZero = allMorphsAreZero && isAllZero;
    const newInterleavedBuffer = new THREE29.InterleavedBuffer(newInterleavedArray, stride);
    newInterleavedBuffer.setUsage(interleavedBuffer.usage);
    for (const [attributeName, morphIndex, attribute] of attributesInGroup) {
      const { itemSize, offset, normalized } = attribute;
      const newAttribute = new THREE29.InterleavedBufferAttribute(newInterleavedBuffer, itemSize, offset, normalized);
      (_a = newMorphAttributes[attributeName]) != null ? _a : newMorphAttributes[attributeName] = [];
      newMorphAttributes[attributeName][morphIndex] = newAttribute;
    }
  }
  for (const [attributeName, morphIndex, attribute] of nonInterleavedAttributes) {
    const originalAttribute = attribute;
    const originalAttributeArray = originalAttribute.array;
    const { itemSize, normalized } = originalAttribute;
    const [newAttributeArray, isAllZero] = remapAttributeArray(
      originalAttributeArray,
      newIndexOriginalIndexMap,
      itemSize
    );
    allMorphsAreZero = allMorphsAreZero && isAllZero;
    (_b = newMorphAttributes[attributeName]) != null ? _b : newMorphAttributes[attributeName] = [];
    newMorphAttributes[attributeName][morphIndex] = new BufferAttribute9(newAttributeArray, itemSize, normalized);
  }
  newGeometry.morphAttributes = allMorphsAreZero ? {} : newMorphAttributes;
}
function removeUnnecessaryVertices(root) {
  const geometryMap = /* @__PURE__ */ new Map();
  root.traverse((obj) => {
    if (!obj.isMesh) {
      return;
    }
    const mesh = obj;
    const geometry = mesh.geometry;
    const originalIndex = geometry.index;
    if (originalIndex == null) {
      return;
    }
    const newGeometryAlreadyExisted = geometryMap.get(geometry);
    if (newGeometryAlreadyExisted != null) {
      mesh.geometry = newGeometryAlreadyExisted;
      return;
    }
    const { isVertexUsed, vertexCount, verticesUsed } = checkIsVertexUsed(geometry.attributes, originalIndex);
    if (verticesUsed === vertexCount) {
      return;
    }
    const { originalIndexNewIndexMap, newIndexOriginalIndexMap } = buildIndexMapsFromIsVertexUsed(isVertexUsed);
    const newGeometry = new THREE29.BufferGeometry();
    copyGeometryProperties(geometry, newGeometry);
    geometryMap.set(geometry, newGeometry);
    reorganizeIndexAttribute(newGeometry, originalIndex, originalIndexNewIndexMap);
    reorganizeGeometryAttributes(newGeometry, geometry.attributes, newIndexOriginalIndexMap);
    reorganizeMorphAttributes(newGeometry, geometry.morphAttributes, newIndexOriginalIndexMap);
    mesh.geometry = newGeometry;
  });
  Array.from(geometryMap.keys()).forEach((originalGeometry) => {
    originalGeometry.dispose();
  });
}

// src/VRMUtils/rotateVRM0.ts
function rotateVRM0(vrm) {
  var _a;
  if (((_a = vrm.meta) == null ? void 0 : _a.metaVersion) === "0") {
    vrm.scene.rotation.y = Math.PI;
  }
}

// src/VRMUtils/index.ts
var VRMUtils = class {
  constructor() {
  }
};
VRMUtils.combineMorphs = combineMorphs;
VRMUtils.combineSkeletons = combineSkeletons;
VRMUtils.deepDispose = deepDispose;
VRMUtils.removeUnnecessaryJoints = removeUnnecessaryJoints;
VRMUtils.removeUnnecessaryVertices = removeUnnecessaryVertices;
VRMUtils.rotateVRM0 = rotateVRM0;
/*!
 * @pixiv/three-vrm-core v3.5.5
 * The implementation of core features of VRM, for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-core is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
/*!
 * @pixiv/three-vrm-materials-mtoon v3.5.5
 * MToon (toon material) module for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-materials-mtoon is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
/*!
 * @pixiv/three-vrm-materials-hdr-emissive-multiplier v3.5.5
 * Support VRMC_hdr_emissiveMultiplier for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-materials-hdr-emissive-multiplier is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
/*!
 * @pixiv/three-vrm-materials-v0compat v3.5.5
 * VRM0.0 materials compatibility layer plugin for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-materials-v0compat is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
/*!
 * @pixiv/three-vrm-node-constraint v3.5.5
 * Node constraint module for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-node-constraint is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */
/*!
 * @pixiv/three-vrm-springbone v3.5.5
 * Spring bone module for @pixiv/three-vrm
 *
 * Copyright (c) 2019-2026 pixiv Inc.
 * @pixiv/three-vrm-springbone is distributed under MIT License
 * https://github.com/pixiv/three-vrm/blob/release/LICENSE
 */

const threeVrm = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
    __proto__: null,
    MToonMaterial,
    MToonMaterialDebugMode,
    MToonMaterialLoaderPlugin,
    MToonMaterialOutlineWidthMode,
    VRM,
    VRMAimConstraint,
    VRMCore,
    VRMCoreLoaderPlugin,
    VRMExpression,
    VRMExpressionLoaderPlugin,
    VRMExpressionManager,
    VRMExpressionMaterialColorBind,
    VRMExpressionMaterialColorType,
    VRMExpressionMorphTargetBind,
    VRMExpressionOverrideType,
    VRMExpressionPresetName,
    VRMExpressionTextureTransformBind,
    VRMFirstPerson,
    VRMFirstPersonLoaderPlugin,
    VRMFirstPersonMeshAnnotationType,
    VRMHumanBoneList,
    VRMHumanBoneName,
    VRMHumanBoneParentMap,
    VRMHumanoid,
    VRMHumanoidHelper,
    VRMHumanoidLoaderPlugin,
    VRMLoaderPlugin,
    VRMLookAt,
    VRMLookAtBoneApplier,
    VRMLookAtExpressionApplier,
    VRMLookAtHelper,
    VRMLookAtLoaderPlugin,
    VRMLookAtRangeMap,
    VRMLookAtTypeName,
    VRMMetaLoaderPlugin,
    VRMNodeConstraint,
    VRMNodeConstraintHelper,
    VRMNodeConstraintLoaderPlugin,
    VRMNodeConstraintManager,
    VRMRequiredHumanBoneName,
    VRMRollConstraint,
    VRMRotationConstraint,
    VRMSpringBoneCollider: VRMSpringBoneCollider$1,
    VRMSpringBoneColliderHelper,
    VRMSpringBoneColliderShape,
    VRMSpringBoneColliderShapeCapsule,
    VRMSpringBoneColliderShapePlane,
    VRMSpringBoneColliderShapeSphere,
    VRMSpringBoneJoint: VRMSpringBoneJoint$1,
    VRMSpringBoneJointHelper,
    VRMSpringBoneLoaderPlugin,
    VRMSpringBoneManager: VRMSpringBoneManager$1,
    VRMUtils
}, Symbol.toStringTag, { value: 'Module' }));

/**
 * Time-uniform helpers for animated shaders.
 *
 * A time uniform is a `float` or `vec4` uniform whose name follows a
 * conventional time spelling (for example `_UTime`, `uTime`, `_Time`, `time`,
 * `fTime` or `u_time`). When a shader declares one, Studio feeds it the
 * wall-clock elapsed seconds automatically in the editor Scene View, Material
 * previews and the exported runtime — no manual wiring required. The author
 * can still pin a single name with `animatedTimeUniform`; it takes precedence.
 *
 * This covers both shapes Studio renders: Classic R3F Custom Shaders, whose
 * descriptor is known when the Material is built, and shaders that arrive
 * already compiled — Open Brush brushes come out of three-icosa's glTF
 * extension. `stampMaterialTimeUniforms` handles the second shape by reading
 * the GLSL off the live Material.
 *
 * Every render path drives the same `userData.xriftTimeUniforms` contract, so
 * stamping a Material is all it takes to make it animate everywhere.
 */
/**
 * Matches conventional time uniform names: _UTime, uTime, _Time, time, fTime,
 * and the underscore-separated `u_time` / `_u_time` spelling that Open Brush
 * brushes use. Open Brush brushes declare `uniform vec4 u_time;`, so leaving
 * the separator out of this pattern froze every animated brush.
 */
const TIME_UNIFORM_NAME = /^_?(?:[uf]_?)?time$/i;
const TIME_UNIFORM_TYPE = new Set(["float", "vec4"]);
/** Parses declared GLSL uniforms (float/vec4) from a shader source stage. */
function declaredScalarUniforms(source) {
    const result = new Map();
    if (!source)
        return result;
    const pattern = /\buniform\s+(?:lowp\s+|mediump\s+|highp\s+)?(float|vec4)\s+([A-Za-z_]\w*)\s*;/g;
    for (const match of source.matchAll(pattern)) {
        const type = match[1];
        const name = match[2];
        if (name)
            result.set(name, type);
    }
    return result;
}
/**
 * Detects time uniforms from a shader's GLSL source (vertex + fragment).
 *
 * Returns specs in declaration order, deduplicated by name. A manually
 * authored `animatedTimeUniform` is merged in (as the first entry) when it is
 * actually a declared float/vec4 uniform.
 */
function detectTimeUniforms(shader) {
    const declared = new Map();
    for (const source of [shader.vertexShader, shader.fragmentShader]) {
        for (const [name, type] of declaredScalarUniforms(source)) {
            declared.set(name, type);
        }
    }
    const specs = [];
    const seen = new Set();
    // A manually authored animatedTimeUniform overrides auto-detection and may
    // name any declared float/vec4 uniform, even a non-time-named one.
    const manual = shader.animatedTimeUniform;
    if (manual && TIME_UNIFORM_TYPE.has(declared.get(manual) ?? "")) {
        specs.push({ name: manual, glslType: declared.get(manual) });
        seen.add(manual);
    }
    for (const [name, glslType] of declared) {
        if (seen.has(name))
            continue;
        if (TIME_UNIFORM_NAME.test(name)) {
            specs.push({ name, glslType });
            seen.add(name);
        }
    }
    return specs;
}
/**
 * Applies the resolved time value onto a live uniform object, tolerating both
 * plain `number`/array uniforms and three.js vector objects (e.g. `Vector4`).
 */
function applyTimeUniformValue(uniform, spec, elapsedSeconds) {
    if (!uniform)
        return;
    if (spec.glslType === "vec4") {
        const t = elapsedSeconds;
        const x = t / 20;
        const y = t;
        const z = t * 2;
        const w = t * 3;
        const value = uniform.value;
        if (value && typeof value === "object" && "set" in value) {
            value.set(x, y, z, w);
        }
        else if (Array.isArray(value)) {
            value[0] = x;
            value[1] = y;
            value[2] = z;
            value[3] = w;
        }
        else {
            uniform.value = [x, y, z, w];
        }
        return;
    }
    uniform.value = elapsedSeconds;
}
/**
 * Records the time uniforms a live material declares onto its `userData`, so
 * every render path drives it from the one `xriftTimeUniforms` contract.
 *
 * Materials Studio builds from a Classic R3F shader are stamped at
 * construction, where the shader descriptor is still in hand. Materials that
 * arrive already built have no descriptor to read: Open Brush brushes come out
 * of three-icosa's glTF extension with their GLSL already compiled in. Those
 * are stamped from their own source instead, which is why this reads
 * `vertexShader`/`fragmentShader` off the material rather than a descriptor.
 *
 * Returns the specs that were stamped, or an empty array when the material
 * declares no time uniform.
 */
function stampMaterialTimeUniforms(material) {
    if (!material || !material.userData)
        return [];
    // A material already carrying specs keeps them: the authored
    // animatedTimeUniform is more specific than anything detected here.
    const existing = material.userData.xriftTimeUniforms;
    if (Array.isArray(existing) && existing.length > 0) {
        return existing;
    }
    const specs = detectTimeUniforms(material).filter(
    // Only keep a spec the material can actually drive. Detection reads GLSL,
    // so a uniform the material never bound would otherwise be recorded as
    // animated and read as working when it is not.
    (spec) => !material.uniforms || spec.name in material.uniforms);
    if (specs.length === 0)
        return [];
    material.userData.xriftTimeUniforms = specs;
    return specs;
}
/**
 * Stamps every material under a loaded object tree. Used right after a glTF
 * finishes loading so brushes animate no matter which render path clones or
 * reassigns the materials afterwards.
 */
function stampObjectTimeUniforms(root) {
    if (!root)
        return 0;
    let stamped = 0;
    root.traverse((object) => {
        const mesh = object;
        if (!mesh.material)
            return;
        const entries = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const entry of entries) {
            if (stampMaterialTimeUniforms(entry).length > 0) {
                stamped += 1;
            }
        }
    });
    return stamped;
}
/**
 * Advances every time uniform recorded on one live material.
 *
 * This is the clock: the editor's Scene View, the previews, the generated
 * world and the Runtime JSON adapter all call it once per frame with the same
 * elapsed seconds, so a shader cannot run on one path and stand still on
 * another.
 */
function advanceMaterialTimeUniforms(material, elapsedSeconds) {
    const specs = material?.userData?.xriftTimeUniforms;
    const uniforms = material?.uniforms;
    if (!Array.isArray(specs) || !uniforms)
        return;
    for (const spec of specs) {
        const uniform = uniforms[spec.name];
        if (uniform) {
            applyTimeUniformValue(uniform, spec, elapsedSeconds);
        }
    }
}
/**
 * Advances the time uniforms of every material under an object tree,
 * including each slot of a multi-material mesh.
 */
function advanceObjectTimeUniforms(root, elapsedSeconds) {
    if (!root)
        return;
    root.traverse((object) => {
        const mesh = object;
        if (!mesh.material)
            return;
        const entries = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const entry of entries) {
            advanceMaterialTimeUniforms(entry, elapsedSeconds);
        }
    });
}

const CLASSIC_SHADER_LIMITS = {
    /**
     * Texels along one axis of a `texture-3d`. WebGL 2 guarantees no more than
     * 256 (MAX_3D_TEXTURE_SIZE), so a larger volume would draw on one device and
     * come out black on another.
     */
    volumeAxis: 256,
    cubeFaces: 6};
/** The variant a mesh wears: its own name first, then the fallback. */
function resolveClassicShaderVariant(shader, meshName = "") {
    const normalizedMeshName = meshName.toLocaleLowerCase();
    return (shader.variants.find((candidate) => candidate.meshNameIncludes &&
        normalizedMeshName.includes(candidate.meshNameIncludes.toLocaleLowerCase())) ??
        shader.variants.find((candidate) => !candidate.meshNameIncludes) ??
        shader.variants[0]);
}
/**
 * How a strip image of `width` x `height` divides into a volume, or why it
 * does not. The editor, the compiler and the code that builds the texture all
 * decide with this function, so an image accepted while authoring is an image
 * that draws.
 */
function resolveClassicShaderVolumeLayout(width, height, slices) {
    if (!(width > 0) || !(height > 0))
        return { error: { reason: "no-size" } };
    const count = slices ?? width / height;
    if (!Number.isInteger(count) || count < 1) {
        return {
            error: slices === undefined
                ? { reason: "not-square", width, height }
                : { reason: "slices" },
        };
    }
    const sliceWidth = width / count;
    if (!Number.isInteger(sliceWidth) || sliceWidth < 1) {
        return { error: { reason: "width", width, slices: count } };
    }
    const limit = CLASSIC_SHADER_LIMITS.volumeAxis;
    if (sliceWidth > limit || height > limit || count > limit) {
        return {
            error: { reason: "too-large", sliceWidth, height, slices: count, limit },
        };
    }
    return { layout: { slices: count, sliceWidth } };
}
/**
 * The time uniforms a shader animates: the ones its GLSL declares under a
 * conventional name, plus the authored `animatedTimeUniform` when it names a
 * number uniform the declaration scan could not see.
 */
function resolveClassicShaderTimeUniforms(shader) {
    const specs = detectTimeUniforms(shader);
    const manual = shader.animatedTimeUniform;
    if (manual &&
        !specs.some((spec) => spec.name === manual) &&
        shader.uniforms[manual]?.kind === "number") {
        return [{ name: manual, glslType: "float" }, ...specs];
    }
    return specs;
}

const {AdditiveBlending: AdditiveBlending$2,BackSide: BackSide$3,ClampToEdgeWrapping: ClampToEdgeWrapping$2,Color: Color$3,CubeTexture,Data3DTexture,DoubleSide: DoubleSide$2,FloatType: FloatType$1,FrontSide: FrontSide$1,HalfFloatType: HalfFloatType$1,LinearFilter: LinearFilter$1,LinearMipmapLinearFilter,Matrix3: Matrix3$1,Matrix4: Matrix4$1,MultiplyBlending: MultiplyBlending$2,NearestFilter,NearestMipmapLinearFilter,NoColorSpace: NoColorSpace$2,NormalBlending: NormalBlending$2,RGBAFormat,RepeatWrapping: RepeatWrapping$1,SRGBColorSpace: SRGBColorSpace$2,ShaderMaterial: ShaderMaterial$2,SubtractiveBlending: SubtractiveBlending$2,UVMapping: UVMapping$1,UniformsLib,UniformsUtils,UnsignedByteType,Vector2: Vector2$1,Vector3: Vector3$2,Vector4: Vector4$1} = await importShared('three');
const CLASSIC_SHADER_BLENDING = {
    normal: NormalBlending$2,
    additive: AdditiveBlending$2,
    multiply: MultiplyBlending$2,
    subtractive: SubtractiveBlending$2,
};
const TIME_UNIFORMS_USER_DATA_KEY = "xriftTimeUniforms";
const FRUSTUM_CULLING_USER_DATA_KEY = "xriftClassicShaderFrustumCulled";
function createClassicShaderMaterial(shader, options = {}) {
    const variant = resolveClassicShaderVariant(shader, options.meshName);
    const ownedTextures = [];
    const authoredUniforms = {};
    for (const [name, uniform] of Object.entries(shader.uniforms)) {
        authoredUniforms[name] = {
            value: createUniformValue(name, uniform, options, ownedTextures),
        };
    }
    // Scene Settings fog has to reach an authored shader. ShaderMaterial.fog is
    // false by default, and then three.js neither defines USE_FOG nor supplies
    // fogColor / fogNear / fogFar, so a `#include <fog_fragment>` does nothing.
    // UniformsUtils.merge would clone the textures too, so only the fog uniforms
    // are cloned; the authored ones come last and win a name clash.
    const uniforms = {
        ...UniformsUtils.clone(UniformsLib.fog),
        ...authoredUniforms,
    };
    const blending = variant?.blending ?? "normal";
    const material = new ShaderMaterial$2({
        name: `${shader.sourceModulePath}:${variant?.name ?? ""}`,
        vertexShader: shader.vertexShader,
        fragmentShader: shader.fragmentShader,
        uniforms,
        defines: { ...(variant?.defines ?? {}) },
        side: variant?.side === "back"
            ? BackSide$3
            : variant?.side === "double"
                ? DoubleSide$2
                : FrontSide$1,
        transparent: variant?.transparent ?? false,
        depthWrite: variant?.depthWrite ?? true,
        blending: CLASSIC_SHADER_BLENDING[blending] ?? NormalBlending$2,
        // three.js draws multiply and subtractive only with premultiplied colour:
        // without it the renderer reports an error and leaves the previous blend
        // function in place. The two modes read the colour as it is written, so
        // nothing else about the shader changes.
        premultipliedAlpha: blending === "multiply" || blending === "subtractive",
        // A shader that includes no fog chunk ignores USE_FOG, so this is safe.
        fog: true,
    });
    const timeUniforms = resolveClassicShaderTimeUniforms(shader);
    if (timeUniforms.length > 0) {
        material.userData[TIME_UNIFORMS_USER_DATA_KEY] = timeUniforms;
    }
    if (variant?.frustumCulled === false) {
        material.userData[FRUSTUM_CULLING_USER_DATA_KEY] = false;
    }
    if (ownedTextures.length > 0) {
        // The clones belong to this Material, so they go when it goes. Listening
        // for the event keeps every existing `material.dispose()` call correct. A
        // disposed Material can be drawn again, which uploads its textures again,
        // so the list is kept for the next dispose.
        material.addEventListener("dispose", () => {
            for (const texture of ownedTextures)
                texture.dispose();
        });
    }
    material.needsUpdate = true;
    return material;
}
/** Draws a shader on a sky mesh: seen from inside, behind everything else. */
function configureClassicShaderSkyMaterial(material) {
    material.side = BackSide$3;
    material.depthTest = false;
    material.depthWrite = false;
    material.needsUpdate = true;
    return material;
}
/** True when the variant this Material was built from opts out of culling. */
function classicShaderDisablesFrustumCulling(material) {
    return material?.userData?.[FRUSTUM_CULLING_USER_DATA_KEY] === false;
}
const FRUSTUM_CULLING_HOLDS = new WeakMap();
const NOTHING_TO_UNDO = () => { };
/**
 * Applies what a Material asks of the mesh wearing it, and returns the undo.
 *
 * Frustum culling belongs to the mesh, not to the Material, so it is switched
 * off while a Material that asks for it is worn and put back when the last
 * such Material is taken off. A mesh with several slots keeps one count.
 */
function applyClassicShaderMeshState(mesh, material) {
    if (!material || !classicShaderDisablesFrustumCulling(material)) {
        return NOTHING_TO_UNDO;
    }
    let hold = FRUSTUM_CULLING_HOLDS.get(mesh);
    if (!hold) {
        hold = { original: mesh.frustumCulled, holders: new Set() };
        FRUSTUM_CULLING_HOLDS.set(mesh, hold);
    }
    // One entry per wearing: the same Material can sit on two slots of a mesh.
    const wearing = {};
    hold.holders.add(wearing);
    mesh.frustumCulled = false;
    return () => {
        const current = FRUSTUM_CULLING_HOLDS.get(mesh);
        if (!current || !current.holders.delete(wearing))
            return;
        if (current.holders.size > 0)
            return;
        FRUSTUM_CULLING_HOLDS.delete(mesh);
        mesh.frustumCulled = current.original;
    };
}
function createUniformValue(name, uniform, options, ownedTextures) {
    switch (uniform.kind) {
        case "number":
            return uniform.value;
        case "color":
            return new Color$3(uniform.value);
        case "vector": {
            const value = uniform.value;
            return value.length === 2
                ? new Vector2$1(value[0] ?? 0, value[1] ?? 0)
                : value.length === 3
                    ? new Vector3$2(value[0] ?? 0, value[1] ?? 0, value[2] ?? 0)
                    : new Vector4$1(value[0] ?? 0, value[1] ?? 0, value[2] ?? 0, value[3] ?? 0);
        }
        case "matrix":
            // Column-major, which is the order three.js stores and GLSL reads.
            return uniform.value.length === 9
                ? new Matrix3$1().fromArray(uniform.value)
                : new Matrix4$1().fromArray(uniform.value);
        case "array":
            // three.js sends a flat array of numbers as it is, for float[], vecN[]
            // and matN[] alike. A copy keeps the document's array out of the renderer.
            return uniform.value.slice();
        case "texture":
        case "texture-3d":
        case "texture-cube": {
            const texture = createUniformTexture(name, uniform, options);
            if (texture)
                ownedTextures.push(texture);
            return texture;
        }
        default:
            // A kind written by a newer Studio. Binding nothing is the honest result.
            return null;
    }
}
function lookupTexture(textures, assetId) {
    if (!textures)
        return null;
    if (textures instanceof Map) {
        return textures.get(assetId) ?? null;
    }
    return (textures[assetId] ?? null);
}
function wrapping(value, fallback) {
    return (value ?? fallback) === "clamp-to-edge"
        ? ClampToEdgeWrapping$2
        : RepeatWrapping$1;
}
function isCompressedTexture(texture) {
    return (texture
        .isCompressedTexture === true);
}
function isDataTexture(texture) {
    return (texture.isDataTexture === true);
}
function isFloatTexture(texture) {
    return texture.type === HalfFloatType$1 || texture.type === FloatType$1;
}
/**
 * Sets how a `texture` or `texture-cube` uniform is filtered.
 *
 * `mipmapped` says the texture has mip levels to read. `filter` then still
 * picks the texels inside one level, and the two closest levels are blended,
 * so a surface shows no line where the level changes. Without mip levels the
 * full-size picture alone is sampled, as it always was.
 *
 * three.js applies `anisotropy` only on this pairing: mip levels blended and a
 * linear `filter`. Anywhere else the number is ignored by the renderer.
 */
function applySamplerFilters(texture, uniform, mipmapped) {
    const nearest = uniform.filter === "nearest";
    texture.magFilter = nearest ? NearestFilter : LinearFilter$1;
    texture.minFilter = !mipmapped
        ? texture.magFilter
        : nearest
            ? NearestMipmapLinearFilter
            : LinearMipmapLinearFilter;
    // Written even when omitted: the Asset's own sampler must not leak in.
    texture.anisotropy = uniform.anisotropy ?? 1;
}
function createUniformTexture(name, uniform, options) {
    const report = (diagnostic) => options.onDiagnostic?.({ ...diagnostic, uniformName: name });
    if (uniform.kind === "texture") {
        const source = lookupTexture(options.textures, uniform.textureAssetId);
        if (!source) {
            report({
                code: "texture-not-loaded",
                assetId: uniform.textureAssetId,
                message: `Custom Shader texture could not be loaded: ${uniform.textureAssetId}`,
            });
            return null;
        }
        const texture = source.clone();
        const compressed = isCompressedTexture(texture);
        const data = isDataTexture(texture);
        const float = isFloatTexture(texture);
        // Float data is numbers, not colour: it has no sRGB encoding to undo.
        texture.colorSpace =
            uniform.colorSpace === "srgb" && !float ? SRGBColorSpace$2 : NoColorSpace$2;
        // Where the mip levels come from. A decoded picture has them built when it
        // is uploaded. A compressed texture carries the levels its file was encoded
        // with, and WebGL cannot build more. Float data gets none: WebGL builds
        // them only with optional extensions, and a sampler that asks for levels
        // the device could not build reads black.
        const mipmaps = uniform.generateMipmaps === true;
        texture.generateMipmaps = mipmaps && !compressed && !float;
        applySamplerFilters(texture, uniform, texture.generateMipmaps ||
            (mipmaps && compressed && texture.mipmaps.length > 1));
        texture.wrapS = wrapping(uniform.wrapS, "repeat");
        texture.wrapT = wrapping(uniform.wrapT, "repeat");
        // The orientation three.js loaders hand a ShaderMaterial: a decoded picture
        // is flipped so its top row is v = 1, while data and compressed textures
        // arrive already arranged. The Asset's own flipY is for glTF surfaces.
        if (data)
            texture.flipY = false;
        else if (!compressed)
            texture.flipY = true;
        texture.mapping = UVMapping$1;
        texture.needsUpdate = true;
        return texture;
    }
    if (uniform.kind === "texture-3d") {
        const source = lookupTexture(options.textures, uniform.textureAssetId);
        if (!source) {
            report({
                code: "texture-not-loaded",
                assetId: uniform.textureAssetId,
                message: `Custom Shader texture could not be loaded: ${uniform.textureAssetId}`,
            });
            return null;
        }
        const volume = resolveVolume(source, uniform.slices, options.readImagePixels);
        if (typeof volume === "string") {
            report({
                code: volume.startsWith("unsupported")
                    ? "texture-unsupported"
                    : "texture-3d-layout",
                assetId: uniform.textureAssetId,
                message: `Custom Shader 3D texture could not be built from ${uniform.textureAssetId}: ${volume}`,
            });
            return null;
        }
        const texture = volume.clone();
        texture.colorSpace =
            uniform.colorSpace === "srgb" ? SRGBColorSpace$2 : NoColorSpace$2;
        // A volume is a table: it is read at full size, without mip levels.
        texture.generateMipmaps = false;
        applySamplerFilters(texture, { filter: uniform.filter }, false);
        texture.wrapS = wrapping(uniform.wrapS, "clamp-to-edge");
        texture.wrapT = wrapping(uniform.wrapT, "clamp-to-edge");
        texture.wrapR = wrapping(uniform.wrapR, "clamp-to-edge");
        // WebGL refuses to flip a volume upload, so rows stay in picture order.
        texture.flipY = false;
        texture.needsUpdate = true;
        return texture;
    }
    const sources = [];
    for (const face of uniform.faces) {
        const source = lookupTexture(options.textures, face.textureAssetId);
        if (!source) {
            report({
                code: "texture-not-loaded",
                assetId: face.textureAssetId,
                message: `Custom Shader texture could not be loaded: ${face.textureAssetId}`,
            });
            return null;
        }
        sources.push(source);
    }
    const cube = resolveCube(sources);
    if (typeof cube === "string") {
        report({
            code: cube.startsWith("unsupported")
                ? "texture-unsupported"
                : "texture-cube-layout",
            message: `Custom Shader cube map could not be built: ${cube}`,
        });
        return null;
    }
    const texture = cube.clone();
    texture.colorSpace =
        uniform.colorSpace === "srgb" ? SRGBColorSpace$2 : NoColorSpace$2;
    // The faces are decoded pictures, so their mip levels can always be built.
    texture.generateMipmaps = uniform.generateMipmaps === true;
    applySamplerFilters(texture, uniform, texture.generateMipmaps);
    texture.needsUpdate = true;
    return texture;
}
/**
 * Rearranges a strip of slices into the row order of a 3D texture.
 *
 * `pixels` is 8-bit RGBA, top row first, `width` x `height`, holding `slices`
 * pictures side by side. The result is slice by slice, each slice row by row:
 * `u` runs along a slice's width, `v` down its height from the top row, and
 * `w` from the leftmost slice to the rightmost.
 */
function sliceClassicShaderVolume(pixels, width, height, slices) {
    const sliceWidth = width / slices;
    const rowBytes = sliceWidth * 4;
    const rows = pixels instanceof Uint8Array || pixels instanceof Uint8ClampedArray
        ? pixels
        : Uint8Array.from(pixels);
    const volume = new Uint8Array(rowBytes * height * slices);
    for (let slice = 0; slice < slices; slice += 1) {
        for (let row = 0; row < height; row += 1) {
            const source = (row * width + slice * sliceWidth) * 4;
            volume.set(rows.subarray(source, source + rowBytes), (slice * height + row) * rowBytes);
        }
    }
    return volume;
}
function describeVolumeLayoutError(error) {
    switch (error.reason) {
        case "no-size":
            return "the image has no size";
        case "not-square":
            return `the image is ${error.width} x ${error.height}, which is not a row of square slices; set slices`;
        case "slices":
            return "slices must be a whole number of 1 or more";
        case "width":
            return `the image width ${error.width} is not a multiple of ${error.slices} slices`;
        default:
            return `the volume is ${error.sliceWidth} x ${error.height} x ${error.slices}; each side may be ${error.limit} texels at most`;
    }
}
const readImagePixelsWithCanvas = (image) => {
    if (!image || typeof image !== "object")
        return null;
    const picture = image;
    const width = picture.naturalWidth || picture.width || 0;
    const height = picture.naturalHeight || picture.height || 0;
    if (picture.data) {
        // Already rows of 8-bit RGBA, for example a DataTexture's image.
        return picture.data.length === width * height * 4
            ? { data: picture.data, width, height }
            : null;
    }
    if (typeof document === "undefined" || !(width > 0) || !(height > 0)) {
        return null;
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context)
        return null;
    context.drawImage(image, 0, 0);
    try {
        return context.getImageData(0, 0, width, height);
    }
    catch {
        // A picture from another origin without CORS cannot be read back.
        return null;
    }
};
/** Volumes already built from a decoded picture, so Materials share them. */
const VOLUME_CACHE = new WeakMap();
function resolveVolume(source, slices, readImagePixels = readImagePixelsWithCanvas) {
    if (isCompressedTexture(source)) {
        return "unsupported: a compressed (KTX2) texture cannot be sliced";
    }
    if (isFloatTexture(source)) {
        return "unsupported: a float texture cannot be sliced";
    }
    const cacheOwner = source.source;
    let cache = VOLUME_CACHE.get(cacheOwner);
    if (!cache) {
        cache = new Map();
        VOLUME_CACHE.set(cacheOwner, cache);
    }
    const cacheKey = slices === undefined ? "auto" : String(slices);
    const cached = cache.get(cacheKey);
    if (cached !== undefined)
        return cached;
    const build = () => {
        const pixels = readImagePixels(source.image);
        if (!pixels)
            return "the image could not be read";
        const { layout, error } = resolveClassicShaderVolumeLayout(pixels.width, pixels.height, slices);
        if (!layout)
            return describeVolumeLayoutError(error);
        const volume = new Data3DTexture(sliceClassicShaderVolume(pixels.data, pixels.width, pixels.height, layout.slices), layout.sliceWidth, pixels.height, layout.slices);
        volume.format = RGBAFormat;
        volume.type = UnsignedByteType;
        volume.unpackAlignment = 1;
        return volume;
    };
    const built = build();
    cache.set(cacheKey, built);
    return built;
}
/** Cube maps already assembled from six decoded pictures. */
const CUBE_CACHE = new WeakMap();
function resolveCube(sources) {
    if (sources.length !== CLASSIC_SHADER_LIMITS.cubeFaces) {
        return `a cube map needs ${CLASSIC_SHADER_LIMITS.cubeFaces} faces`;
    }
    if (sources.some((source) => isCompressedTexture(source))) {
        return "unsupported: a compressed (KTX2) texture cannot be a cube face";
    }
    if (sources.some((source) => isFloatTexture(source))) {
        return "unsupported: a float texture cannot be a cube face";
    }
    const first = sources[0];
    if (!first)
        return "a cube map needs 6 faces";
    const cacheOwner = first.source;
    let cache = CUBE_CACHE.get(cacheOwner);
    if (!cache) {
        cache = new Map();
        CUBE_CACHE.set(cacheOwner, cache);
    }
    const cacheKey = sources.map((source) => source.source.uuid).join("|");
    const cached = cache.get(cacheKey);
    if (cached !== undefined)
        return cached;
    const build = () => {
        const images = sources.map((source) => source.image);
        const sizes = images.map((image) => {
            const picture = (image ?? {});
            return [
                picture.naturalWidth || picture.width || 0,
                picture.naturalHeight || picture.height || 0,
            ];
        });
        const size = sizes[0]?.[0] ?? 0;
        if (!(size > 0))
            return "a face image has no size";
        if (sizes.some(([width, height]) => width !== size || height !== size)) {
            return `every face must be the same square size; got ${sizes
                .map(([width, height]) => `${width} x ${height}`)
                .join(", ")}`;
        }
        const cube = new CubeTexture(images);
        cube.format = first.format;
        cube.type = first.type;
        return cube;
    };
    const built = build();
    cache.set(cacheKey, built);
    return built;
}

const {ClampToEdgeWrapping: ClampToEdgeWrapping$1,FileLoader,FloatType,HalfFloatType,LinearFilter,Loader,NoColorSpace: NoColorSpace$1} = await importShared('three');
/**
 * Float data for a Custom Shader `sampler2D`, read from an EXR Texture Asset.
 *
 * Kept apart from the Material builder so that a world without such a uniform
 * does not carry the EXR decoder.
 */
/**
 * The widest sample type stored in an EXR file's first part.
 *
 * EXR keeps a type per channel: 16-bit half floats, 32-bit floats or 32-bit
 * unsigned integers. Returns null when the bytes are not an EXR header.
 */
function readExrSampleType(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    if (bytes.length < 8 || view.getUint32(0, true) !== 20000630)
        return null;
    let offset = 8;
    // This file is shipped into published worlds, and the platform's code check
    // refuses a world that builds a string from character codes (it reads that
    // as obfuscation). EXR header names are ASCII, which a TextDecoder reads as
    // they are.
    const decoder = new TextDecoder();
    const readName = () => {
        let end = offset;
        while (end < bytes.length && bytes[end] !== 0)
            end += 1;
        if (end >= bytes.length)
            return null;
        const name = decoder.decode(bytes.subarray(offset, end));
        offset = end + 1;
        return name;
    };
    for (;;) {
        const name = readName();
        if (name === null)
            return null;
        // An empty name ends the header without a channel list.
        if (name === "")
            return null;
        const type = readName();
        if (type === null || offset + 4 > bytes.length)
            return null;
        const size = view.getInt32(offset, true);
        offset += 4;
        if (size < 0 || offset + size > bytes.length)
            return null;
        if (name !== "channels" || type !== "chlist") {
            offset += size;
            continue;
        }
        const end = offset + size;
        let widest = null;
        while (offset < end && bytes[offset] !== 0) {
            if (readName() === null || offset + 16 > end)
                return null;
            // 0 is a 32-bit unsigned integer, 1 a half float, 2 a 32-bit float.
            const sampleType = view.getInt32(offset, true);
            offset += 16;
            if (sampleType === 1)
                widest ?? (widest = "half");
            else
                widest = "float";
        }
        return widest;
    }
}
/**
 * Decodes an EXR as a data texture in the precision the file stores.
 *
 * A half-float file stays 16-bit, which every WebGL 2 device can filter. A
 * 32-bit file stays 32-bit so that values wider than a half float (16-bit
 * integers, large coordinates) arrive exactly; filtering those linearly needs
 * a device that supports it, so `filter: "nearest"` is the portable choice.
 * Rows are arranged the way three.js arranges every EXR: the picture's top row
 * is v = 1, as it is for an 8-bit image.
 */
function createClassicShaderDataTexture(buffer) {
    const type = readExrSampleType(buffer) === "float" ? FloatType : HalfFloatType;
    const texture = new EXRLoader()
        .setDataType(type)
        .createDataTexture(buffer);
    texture.colorSpace = NoColorSpace$1;
    texture.generateMipmaps = false;
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.wrapS = ClampToEdgeWrapping$1;
    texture.wrapT = ClampToEdgeWrapping$1;
    texture.flipY = false;
    texture.needsUpdate = true;
    return texture;
}
/**
 * Loads an EXR Texture Asset as Custom Shader float data.
 *
 * A three.js Loader, so a published world reads the file the way it reads
 * every other Asset and React Three Fiber's `useLoader` keeps one decoded
 * texture per URL.
 */
class XriftClassicShaderDataTextureLoader extends Loader {
    load(url, onLoad, onProgress, onError) {
        const loader = new FileLoader(this.manager);
        loader.setResponseType("arraybuffer");
        loader.setPath(this.path);
        loader.setRequestHeader(this.requestHeader);
        loader.setWithCredentials(this.withCredentials);
        loader.load(url, (buffer) => {
            try {
                onLoad(createClassicShaderDataTexture(buffer));
            }
            catch (error) {
                if (onError)
                    onError(error);
                else
                    console.error(error);
            }
        }, onProgress, onError);
    }
}

/** Match the official Mirror default without counting recursive renderer passes. */
function installMirrorReflectionInterval(reflector, reflectionInterval = 2) {
    const interval = Math.max(1, Math.floor(reflectionInterval));
    let frame = 0;
    const originalOnBeforeRender = reflector.onBeforeRender.bind(reflector);
    reflector.onBeforeRender = (...args) => {
        if (frame % interval !== 0)
            return;
        originalOnBeforeRender(...args);
    };
    // Call exactly once from useFrame. Both XR eyes share this decision, and a
    // nested Reflector render must not advance the counter between the eyes.
    return () => {
        frame += 1;
    };
}

const {Vector4} = await importShared('three');

/** Apply authored brush controls identically in the editor and publication. */
function applyOpenBrushMaterialProperties(material, properties, shaderTextures = {}) {
    const shader = material;
    const uniforms = shader.uniforms;
    if (!uniforms)
        return;
    for (const [uniformName, texture] of Object.entries(shaderTextures)) {
        if (uniforms[uniformName])
            uniforms[uniformName].value = texture;
    }
    if (uniforms.u_Shininess) {
        uniforms.u_Shininess.value = 1 - properties.pbrMetallicRoughness.roughnessFactor;
    }
    if (uniforms.u_Cutoff && properties.alphaMode === "MASK") {
        uniforms.u_Cutoff.value = properties.alphaCutoff;
    }
    const factor = properties.pbrMetallicRoughness.baseColorFactor;
    const varyingDeclaration = "in vec4 v_color;";
    const varyingIndex = shader.fragmentShader?.indexOf(varyingDeclaration) ?? -1;
    if (varyingIndex < 0 || !shader.fragmentShader)
        return;
    if (!uniforms.xriftBaseColorFactor) {
        uniforms.xriftBaseColorFactor = { value: new Vector4(...factor) };
        const bodyStart = varyingIndex + varyingDeclaration.length;
        const shaderHeader = shader.fragmentShader.slice(0, bodyStart);
        const shaderBody = shader.fragmentShader
            .slice(bodyStart)
            .replace(/\bv_color\b/g, "(v_color * xriftBaseColorFactor)");
        // Keep the vertex/fragment varying name identical. Renaming only the
        // fragment input makes WebGL reject the linked shader program.
        shader.fragmentShader = `${shaderHeader}\nuniform vec4 xriftBaseColorFactor;${shaderBody}`;
    }
    else if (uniforms.xriftBaseColorFactor.value instanceof Vector4) {
        uniforms.xriftBaseColorFactor.value.set(...factor);
    }
    else {
        uniforms.xriftBaseColorFactor.value = new Vector4(...factor);
    }
    shader.needsUpdate = true;
}

/** Defaults from the normative MToon 1.0 JSON schema. */
const MTOON_DEFAULTS = Object.freeze({
    specVersion: "1.0",
    transparentWithZWrite: false,
    renderQueueOffsetNumber: 0,
    shadeColorFactor: [1, 1, 1],
    shadingShiftFactor: 0,
    shadingToonyFactor: 0.9,
    giEqualizationFactor: 0.9,
    matcapFactor: [1, 1, 1],
    parametricRimColorFactor: [0, 0, 0],
    rimLightingMixFactor: 1,
    parametricRimFresnelPowerFactor: 5,
    parametricRimLiftFactor: 0,
    outlineWidthMode: "none",
    outlineWidthFactor: 0,
    outlineColorFactor: [0, 0, 0],
    outlineLightingMixFactor: 1,
    uvAnimationScrollXSpeedFactor: 0,
    uvAnimationScrollYSpeedFactor: 0,
    uvAnimationRotationSpeedFactor: 0,
});

const {AdditiveBlending: AdditiveBlending$1,BackSide: BackSide$2,BufferGeometry: BufferGeometry$2,Color: Color$2,DoubleSide: DoubleSide$1,FrontSide,InstancedMesh,Material,Matrix3,Mesh: Mesh$2,MultiplyBlending: MultiplyBlending$1,NormalBlending: NormalBlending$1,SkinnedMesh,SubtractiveBlending: SubtractiveBlending$1,Vector2} = await importShared('three');
const opacityBindings = new WeakMap();
/** Three r185 uses a vec4 varying even for RGB color attributes. */
function prepareMToonVertexColorShader(material) {
    // Keep three-vrm's RGB-only vertex color behavior on both vec3 and vec4
    // varyings, without applying the color attribute's alpha to opacity.
    const fragmentShader = material.fragmentShader
        .replace("diffuseColor.rgb *= vColor;", "diffuseColor.rgb *= vColor.rgb;")
        .replace("material.shadeColor.rgb *= vColor;", "material.shadeColor.rgb *= vColor.rgb;");
    if (fragmentShader !== material.fragmentShader) {
        material.fragmentShader = fragmentShader;
        material.needsUpdate = true;
    }
}
/** three-vrm uses UV0; retain Studio's per-slot glTF texture coordinates. */
function bindTextureUvChannels(material, textures) {
    const entries = [
        ["map", textures.baseColorMap], ["normalMap", textures.normalMap],
        ["emissiveMap", textures.emissiveMap], ["shadeMultiplyTexture", textures.shadeMultiplyMap],
        ["outlineWidthMultiplyTexture", textures.outlineWidthMultiplyMap], ["xriftOpacity", textures.opacityMap],
        ["shadingShiftTexture", textures.shadingShiftMap], ["rimMultiplyTexture", textures.rimMultiplyMap],
        ["uvAnimationMaskTexture", textures.uvAnimationMaskMap],
    ];
    const alternate = entries.filter((entry) => !!entry[1] && entry[1].channel > 0);
    if (!alternate.length)
        return;
    const channels = [...new Set(alternate.map(([, texture]) => texture.channel))];
    const declarations = channels.map(channel => `varying vec2 xriftUv${channel};`).join("\n");
    material.vertexShader = `${declarations}\n${material.vertexShader}`.replace("void main() {", `void main() {\n${channels.map(channel => `xriftUv${channel} = uv${channel};`).join("\n")}`);
    material.fragmentShader = `${declarations}\nvec2 xriftAnimatedUv(vec2 value, float mask) {
    float c = cos(uvAnimationRotationPhase * mask);
    float s = sin(uvAnimationRotationPhase * mask);
    return mat2(c, -s, s, c) * (value - 0.5) + 0.5 + vec2(uvAnimationScrollXOffset, uvAnimationScrollYOffset) * mask;
  }\n${material.fragmentShader}`;
    // Move the helper below its uniforms so GLSL names are declared first.
    const helperStart = material.fragmentShader.indexOf("vec2 xriftAnimatedUv");
    const helperEnd = material.fragmentShader.indexOf("}\n", helperStart) + 2;
    const helper = material.fragmentShader.slice(helperStart, helperEnd);
    material.fragmentShader = material.fragmentShader.slice(0, helperStart) + material.fragmentShader.slice(helperEnd);
    material.fragmentShader = material.fragmentShader.replace("void main() {", `${helper}\nvoid main() {`);
    material.defines.MTOON_USE_UV = true;
    material.defines.MTOON_UVS_VERTEX_ONLY = false;
    // Match Three's own empty macro when it also enables this channel for a map.
    for (const channel of channels)
        material.defines[`USE_UV${channel}`] = "";
    for (const [name, texture] of alternate) {
        const channel = texture.channel;
        if (name === "outlineWidthMultiplyTexture") {
            material.vertexShader = material.vertexShader.replace(/(outlineWidthMultiplyTextureUvTransform\s*\*\s*vec3\(\s*)vUv(\s*,)/g, `$1xriftUv${channel}$2`);
        }
        else if (name === "uvAnimationMaskTexture") {
            material.fragmentShader = material.fragmentShader.replace(/(uvAnimationMaskTextureUvTransform\s*\*\s*vec3\(\s*)uv(\s*,)/g, `$1xriftUv${channel}$2`);
        }
        else {
            const transform = name === "xriftOpacity" ? "xriftOpacityUvTransform" : `${name}UvTransform`;
            material.fragmentShader = material.fragmentShader.replace(new RegExp(`(${transform}\\s*\\*\\s*vec3\\(\\s*)uv(\\s*,)`, "g"), `$1xriftAnimatedUv(xriftUv${channel}, uvAnimMask)$2`);
        }
    }
    const cacheKey = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => `${cacheKey()}:xrift-uv-${alternate.map(([name, texture]) => `${name}:${texture.channel}`).join(",")}`;
}
// MToon uses its own UV/shading chunks. Keep Studio's separate Opacity Map
// before alpha test, without replacing the upstream toon lighting shader.
function bindOpacityMap(material, binding) {
    opacityBindings.set(material, binding);
    material.defines.MTOON_USE_UV = true;
    material.defines.MTOON_UVS_VERTEX_ONLY = false;
    const uniforms = material.uniforms;
    uniforms.xriftOpacityMap = { value: binding.texture };
    uniforms.xriftOpacityUvTransform = { value: new Matrix3() };
    if (!material.fragmentShader.includes("uniform sampler2D xriftOpacityMap;"))
        material.fragmentShader = material.fragmentShader.replace("uniform float opacity;", "uniform float opacity;\nuniform sampler2D xriftOpacityMap;\nuniform mat3 xriftOpacityUvTransform;").replace("#include <alphatest_fragment>", `diffuseColor.a *= texture2D(xriftOpacityMap, (xriftOpacityUvTransform * vec3(uv, 1.0)).xy).${binding.channel};\n#include <alphatest_fragment>`);
    const update = material.update.bind(material);
    material.update = (delta) => {
        if (binding.texture.matrixAutoUpdate)
            binding.texture.updateMatrix();
        uniforms.xriftOpacityUvTransform.value.copy(binding.texture.matrix);
        update(delta);
    };
    const cacheKey = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => `${cacheKey()}:xrift-opacity-${binding.channel}`;
}
/** Uses three-vrm's shader with canonical linear glTF colors. */
function createMToonMaterial(properties, textures = {}, doubleSided = properties.doubleSided) {
    const settings = { ...MTOON_DEFAULTS, ...properties.extensions.VRMC_materials_mtoon };
    const [r, g, b, alpha] = properties.pbrMetallicRoughness.baseColorFactor;
    const transparent = properties.alphaMode === "BLEND" ||
        (properties.blending !== undefined && properties.blending !== "normal");
    const depthWrite = properties.depthWrite === "on" ? true : properties.depthWrite === "off" ? false :
        properties.alphaMode !== "BLEND" || settings.transparentWithZWrite;
    const material = new MToonMaterial({
        color: new Color$2(r, g, b),
        opacity: properties.alphaMode === "OPAQUE" ? 1 : alpha,
        transparent,
        depthWrite,
        alphaTest: properties.alphaMode === "MASK" ? properties.alphaCutoff : 0,
        alphaToCoverage: properties.alphaToCoverage ?? false,
        blending: { normal: NormalBlending$1, additive: AdditiveBlending$1, multiply: MultiplyBlending$1, subtractive: SubtractiveBlending$1 }[properties.blending ?? "normal"],
        side: doubleSided ? DoubleSide$1 : FrontSide,
        ...(textures.baseColorMap ? { map: textures.baseColorMap } : {}),
        ...(textures.normalMap ? { normalMap: textures.normalMap } : {}),
        normalScale: new Vector2(properties.normalTexture?.scale ?? 1, properties.normalTexture?.scale ?? 1),
        emissive: new Color$2(...properties.emissiveFactor),
        emissiveIntensity: properties.extensions.KHR_materials_emissive_strength?.emissiveStrength ?? 1,
        ...(textures.emissiveMap ? { emissiveMap: textures.emissiveMap } : {}),
        shadeColorFactor: new Color$2(...settings.shadeColorFactor),
        ...(textures.shadeMultiplyMap ? { shadeMultiplyTexture: textures.shadeMultiplyMap } : {}),
        shadingShiftFactor: settings.shadingShiftFactor,
        shadingToonyFactor: settings.shadingToonyFactor,
        giEqualizationFactor: settings.giEqualizationFactor,
        ...(textures.shadingShiftMap ? { shadingShiftTexture: textures.shadingShiftMap } : {}),
        shadingShiftTextureScale: settings.shadingShiftTexture?.scale ?? 1,
        matcapFactor: new Color$2(...settings.matcapFactor),
        ...(textures.matcapMap ? { matcapTexture: textures.matcapMap } : {}),
        parametricRimColorFactor: new Color$2(...settings.parametricRimColorFactor),
        ...(textures.rimMultiplyMap ? { rimMultiplyTexture: textures.rimMultiplyMap } : {}),
        rimLightingMixFactor: settings.rimLightingMixFactor,
        parametricRimFresnelPowerFactor: settings.parametricRimFresnelPowerFactor,
        parametricRimLiftFactor: settings.parametricRimLiftFactor,
        outlineWidthMode: settings.outlineWidthMode,
        outlineWidthFactor: settings.outlineWidthFactor,
        ...(textures.outlineWidthMultiplyMap ? { outlineWidthMultiplyTexture: textures.outlineWidthMultiplyMap } : {}),
        outlineColorFactor: new Color$2(...settings.outlineColorFactor),
        outlineLightingMixFactor: settings.outlineLightingMixFactor,
        ...(textures.uvAnimationMaskMap ? { uvAnimationMaskTexture: textures.uvAnimationMaskMap } : {}),
        uvAnimationScrollXSpeedFactor: settings.uvAnimationScrollXSpeedFactor,
        uvAnimationScrollYSpeedFactor: settings.uvAnimationScrollYSpeedFactor,
        uvAnimationRotationSpeedFactor: settings.uvAnimationRotationSpeedFactor,
        v0CompatShade: settings.extras?.xriftVrm0CompatShade ?? false,
        ignoreVertexColor: !properties.vertexColors,
    });
    prepareMToonVertexColorShader(material);
    if (textures.opacityMap)
        bindOpacityMap(material, { texture: textures.opacityMap, channel: properties.opacityChannel ?? "a" });
    bindTextureUvChannels(material, textures);
    // Material assets can be shared by painted models and unpainted primitives.
    // Enable the color attribute only for the geometry being drawn, so models
    // retain GLB COLOR_0 without requesting a missing attribute on other meshes.
    material.onBeforeRender = (_renderer, _scene, _camera, geometry) => {
        const vertexColors = properties.vertexColors === true && geometry.hasAttribute("color");
        if (material.vertexColors !== vertexColors) {
            material.vertexColors = vertexColors;
            material.needsUpdate = true;
        }
        material.update(0);
    };
    material.update(0);
    material.userData.xriftMToonRenderOrder = transparent ? (settings.transparentWithZWrite ? 0 : 19) + settings.renderQueueOffsetNumber : 0;
    return material;
}
const OUTLINE_KEY = "xriftMToonOutline";
const outlinesByMesh = new WeakMap();
const sourceRenderOrders = new WeakMap();
const isMToon = (material) => material.isMToonMaterial === true;
/** Remove three-vrm's generated outline groups before applying authored slots. */
function removeNativeMToonOutlines(root) {
    root.traverse((object) => {
        const mesh = object;
        if (!mesh.isMesh || !Array.isArray(mesh.material))
            return;
        const originals = mesh.material;
        const kept = originals.map((material, index) => ({ material, index })).filter(({ material }) => !isMToon(material) || !material.isOutline);
        if (kept.length === originals.length)
            return;
        const indices = new Map(kept.map(({ index }, current) => [index, current]));
        const source = mesh.geometry;
        // Share buffer attributes; only group metadata belongs to this mesh.
        const geometry = new BufferGeometry$2();
        geometry.index = source.index;
        geometry.attributes = { ...source.attributes };
        geometry.morphAttributes = { ...source.morphAttributes };
        geometry.morphTargetsRelative = source.morphTargetsRelative;
        geometry.drawRange = { ...source.drawRange };
        geometry.boundingBox = source.boundingBox?.clone() ?? null;
        geometry.boundingSphere = source.boundingSphere?.clone() ?? null;
        geometry.groups = source.groups.flatMap(group => {
            const materialIndex = indices.get(group.materialIndex ?? 0);
            return materialIndex === undefined ? [] : [{ ...group, materialIndex }];
        });
        mesh.geometry = geometry;
        mesh.material = kept.length === 1 ? kept[0].material : kept.map(({ material }) => material);
    });
}
/**
 * Outline passes share the original geometry, skeleton and morph weights.
 * Material arrays keep their group indices; unrelated slots never get an
 * outline. Generated children are excluded from picking and later traversal.
 */
function attachMToonOutlines(root) {
    const meshes = [];
    root.traverse((object) => {
        if (object.isMesh && !object.userData[OUTLINE_KEY])
            meshes.push(object);
    });
    const cleanups = [];
    for (const mesh of meshes) {
        outlinesByMesh.get(mesh)?.();
        const sourceMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        // Native VRM loaders create their own MToon materials. Prepare those
        // surfaces too, including materials which have no outline pass.
        sourceMaterials.forEach(material => { if (isMToon(material))
            prepareMToonVertexColorShader(material); });
        const orders = sourceMaterials.map(material => material.userData.xriftMToonRenderOrder).filter((value) => typeof value === "number");
        if (orders.length) {
            if (!sourceRenderOrders.has(mesh))
                sourceRenderOrders.set(mesh, mesh.renderOrder);
            mesh.renderOrder = Math.max(...orders);
        }
        else if (sourceRenderOrders.has(mesh)) {
            mesh.renderOrder = sourceRenderOrders.get(mesh);
            sourceRenderOrders.delete(mesh);
        }
        if (!sourceMaterials.some((material) => {
            const toon = material;
            return isMToon(material) && !toon.isOutline && toon.outlineWidthMode !== "none" && toon.outlineWidthFactor > 0;
        }))
            continue;
        const ownedMaterials = sourceMaterials.map((source) => {
            const toon = source;
            if (!isMToon(source) || toon.isOutline || toon.outlineWidthMode === "none" || toon.outlineWidthFactor <= 0) {
                const hidden = new Material();
                hidden.visible = false;
                return hidden;
            }
            const outline = toon.clone();
            outline.uniforms = toon.uniforms;
            outline.name = `${source.name} (Outline)`;
            outline.isOutline = true;
            outline.side = BackSide$2;
            // MToon's outline setter regenerates its defines. Retain the alternate
            // attributes used by Studio's per-slot texture coordinates.
            for (const [key, value] of Object.entries(toon.defines)) {
                if (/^USE_UV[1-3]$/.test(key))
                    outline.defines[key] = value;
            }
            // ShaderMaterial.copy clones uniforms, while MToon explicitly retains
            // its texture references. Retain our extra alpha sampler as well.
            const opacity = opacityBindings.get(toon);
            if (opacity) {
                // clone already copied the patched GLSL; install only the binding.
                bindOpacityMap(outline, opacity);
            }
            outline.onBeforeRender = () => outline.update(0);
            const cacheKey = outline.customProgramCacheKey.bind(outline);
            let shaderHash = 2166136261;
            for (const character of outline.vertexShader + outline.fragmentShader)
                shaderHash = Math.imul(shaderHash ^ character.charCodeAt(0), 16777619);
            outline.customProgramCacheKey = () => `${cacheKey()}:xrift-${shaderHash >>> 0}`;
            return outline;
        });
        const outlineMaterials = Array.isArray(mesh.material) ? ownedMaterials : ownedMaterials[0];
        let outlineMesh;
        if (mesh.isSkinnedMesh) {
            const source = mesh;
            const skinned = new SkinnedMesh(mesh.geometry, outlineMaterials);
            skinned.bindMode = source.bindMode;
            skinned.skeleton = source.skeleton;
            skinned.bindMatrix.copy(source.bindMatrix);
            skinned.bindMatrixInverse.copy(source.bindMatrixInverse);
            outlineMesh = skinned;
        }
        else if (mesh.isInstancedMesh) {
            const source = mesh;
            const instanced = new InstancedMesh(mesh.geometry, outlineMaterials, source.count);
            instanced.instanceMatrix = source.instanceMatrix;
            instanced.morphTexture = source.morphTexture;
            instanced.count = source.count;
            outlineMesh = instanced;
        }
        else {
            outlineMesh = new Mesh$2(mesh.geometry, outlineMaterials);
        }
        outlineMesh.name = `${mesh.name} (MToon Outline)`;
        outlineMesh.userData[OUTLINE_KEY] = true;
        outlineMesh.morphTargetDictionary = mesh.morphTargetDictionary;
        outlineMesh.morphTargetInfluences = mesh.morphTargetInfluences;
        outlineMesh.frustumCulled = mesh.frustumCulled;
        outlineMesh.renderOrder = mesh.renderOrder;
        outlineMesh.layers.mask = mesh.layers.mask;
        outlineMesh.raycast = () => { };
        mesh.add(outlineMesh);
        const dispose = () => {
            mesh.remove(outlineMesh);
            ownedMaterials.forEach((material) => material.dispose());
            if (outlinesByMesh.get(mesh) === dispose)
                outlinesByMesh.delete(mesh);
        };
        outlinesByMesh.set(mesh, dispose);
        cleanups.push(() => { if (outlinesByMesh.get(mesh) === dispose)
            dispose(); });
    }
    return { dispose: () => cleanups.forEach((cleanup) => cleanup()) };
}
const materialFrames = new WeakMap();
/** Advance each surface once; outline passes share the surface uniforms. */
function updateMToonMaterials(root, delta, frameNumber, frameSource) {
    const updated = new Set();
    root.traverse(object => {
        const mesh = object;
        if (!mesh.isMesh || object.userData[OUTLINE_KEY])
            return;
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            if (isMToon(material) && !updated.has(material) && !material.isOutline) {
                materialFrames.get(material);
                material.update(delta);
                updated.add(material);
            }
        }
    });
}

const {Object3D: Object3D$1} = await importShared('three');
const { VRMSpringBoneCollider, VRMSpringBoneJoint, VRMSpringBoneManager } = threeVrm;
/** userData survives Object3D.clone(), so the id finds the same object in any copy. */
const TARGET_KEY = "xriftVrmSpringBoneTarget";
/** A hidden tab resumes with a long frame. Cap it like the animation mixers do. */
const MAX_STEP_SECONDS = 0.1;
const setups = new WeakMap();
/**
 * Object3D.clone() builds a collider without its shape, and the collider's
 * updateWorldMatrix() then reads `shape.offset` and throws. Box3.setFromObject()
 * and getWorldPosition() reach it, so one cloned avatar took the editor down.
 * The copy keeps the shape, which no simulation mutates.
 */
class CloneableVRMSpringBoneCollider extends VRMSpringBoneCollider {
    copy(source, recursive) {
        super.copy(source, recursive);
        if (source instanceof VRMSpringBoneCollider) {
            this.shape = source.shape;
        }
        return this;
    }
}
/**
 * Records a loaded VRM's spring bones so drawn clones can be bound to them.
 *
 * Call right after loading, before anything clones the scene. Nothing updates
 * the loaded objects, so three-vrm's joints on them are released: its center
 * cache would otherwise be copied into every clone, and a bone it owns stops
 * following its own position, rotation and scale.
 */
function prepareVrmSpringBones(scene, manager) {
    scene.traverse((object) => {
        if (object instanceof VRMSpringBoneCollider && !(object instanceof CloneableVRMSpringBoneCollider)) {
            Object.setPrototypeOf(object, CloneableVRMSpringBoneCollider.prototype);
        }
    });
    if (!manager || setups.has(scene))
        return;
    const targetIds = new Map();
    const target = (object) => {
        let id = targetIds.get(object);
        if (id === undefined) {
            id = targetIds.size;
            targetIds.set(object, id);
            object.userData[TARGET_KEY] = id;
        }
        return id;
    };
    const groupIds = new Map();
    const colliderGroups = [];
    const joints = Array.from(manager.joints, (joint) => ({
        bone: target(joint.bone),
        child: joint.child ? target(joint.child) : null,
        center: joint.center ? target(joint.center) : null,
        settings: { ...joint.settings, gravityDir: joint.settings.gravityDir.clone() },
        colliderGroups: joint.colliderGroups.map((group) => {
            let id = groupIds.get(group);
            if (id === undefined) {
                id = colliderGroups.length;
                groupIds.set(group, id);
                colliderGroups.push({ name: group.name, colliders: group.colliders.map(target) });
            }
            return id;
        }),
    }));
    for (const joint of manager.joints) {
        joint.center = null;
        joint.bone.matrixAutoUpdate = Object3D$1.DEFAULT_MATRIX_AUTO_UPDATE;
    }
    setups.set(scene, { joints, colliderGroups });
}
/**
 * Binds the spring bones recorded for `source` to their copies under `root`.
 * Returns null when `root` holds none of them: a model without spring bones,
 * or one expanded node that does not contain the moving bones.
 */
function bindVrmSpringBones(source, root) {
    const setup = setups.get(source);
    if (!setup || setup.joints.length === 0)
        return null;
    const targets = new Map();
    root.traverse((object) => {
        const id = object.userData[TARGET_KEY];
        if (typeof id === "number" && !targets.has(id))
            targets.set(id, object);
    });
    const colliderGroups = setup.colliderGroups.map((group) => ({
        name: group.name,
        colliders: group.colliders.flatMap((id) => {
            const collider = targets.get(id);
            return collider instanceof VRMSpringBoneCollider ? [collider] : [];
        }),
    }));
    const manager = new VRMSpringBoneManager();
    const centers = new Set();
    for (const joint of setup.joints) {
        const bone = targets.get(joint.bone);
        const child = joint.child === null ? null : targets.get(joint.child);
        if (!bone || child === undefined)
            continue;
        const bound = new VRMSpringBoneJoint(bone, child, joint.settings, joint.colliderGroups.flatMap((index) => colliderGroups[index] ?? []));
        const center = joint.center === null ? undefined : targets.get(joint.center);
        if (center) {
            // A copy of a bound clone carries a JSON copy of three-vrm's inverse
            // cache, which its center setter would mistake for a live one.
            if (!centers.has(center)) {
                centers.add(center);
                delete center.userData.inverseCacheProxy;
            }
            bound.center = center;
        }
        manager.addJoint(bound);
    }
    if (manager.joints.size === 0)
        return null;
    manager.setInitState();
    let settled = false;
    return {
        manager,
        update(delta) {
            if (!settled) {
                root.updateWorldMatrix(true, true);
                manager.reset();
                settled = true;
                return;
            }
            manager.update(Math.min(Math.max(delta, 0), MAX_STEP_SECONDS));
        },
        reset() {
            manager.reset();
            settled = false;
        },
        dispose() {
            manager.reset();
            for (const joint of manager.joints) {
                joint.center = null;
                joint.bone.matrixAutoUpdate = Object3D$1.DEFAULT_MATRIX_AUTO_UPDATE;
            }
        },
    };
}

const {BufferGeometry: BufferGeometry$1,InstancedBufferAttribute} = await importShared('three');

/**
 * Per-instance attributes of `EXT_mesh_gpu_instancing`, delivered per instance.
 *
 * three.js builds an InstancedMesh from TRANSLATION / ROTATION / SCALE and turns
 * `_COLOR_0` into `instanceColor`. What it does with every other instance
 * attribute (an application's own, such as `_AOFFSET`) depends on its release.
 * Up to r185 it put them on the geometry as plain per-vertex BufferAttributes,
 * on the one geometry every node of that mesh shares, so a shader reading one
 * received the values of the first few instances as if they belonged to the
 * first few vertices. From r186 it gives the instanced Mesh a geometry of its
 * own and delivers them per instance, under the glTF spelling only.
 *
 * This plugin gives the instanced Mesh InstancedBufferAttributes, one value
 * per instance, under the glTF spelling and the lower-cased one, whichever of
 * the two loaders built the Mesh. Which attribute belongs to which Mesh is
 * read from the glTF JSON through the parser's associations, never guessed
 * from counts, so a model that declares no such attribute is returned before
 * any object is read.
 *
 * The Editor, the Runtime loader and the generated world all register it, so
 * one GLB draws the same way in Edit, Play and a published world. A generated
 * world is built with the official template's three, which is older than the
 * editor's, so both loaders stay in use. The GLB bytes are never rewritten.
 */
function registerGltfInstanceAttributes(loader) {
    // GLTFLoader ignores a callback it already holds, so a loader shared by
    // several loads (React Three Fiber's useLoader) is registered only once.
    loader.register(createGltfInstanceAttributesPlugin);
    return loader;
}
const GPU_INSTANCING_EXTENSION = "EXT_mesh_gpu_instancing";
function createGltfInstanceAttributesPlugin(parser) {
    return {
        // The key three.js files this plugin under; it is not a glTF extension.
        name: "XRIFT_instance_attributes",
        afterRoot: () => {
            const declared = readDeclaredInstanceAttributes(parser.json);
            return declared.size > 0
                ? bindDeclaredInstanceAttributes(parser, declared)
                : null;
        },
    };
}
/**
 * The instance attributes the glTF JSON declares, by node index.
 *
 * Only application-specific semantics are taken, which glTF spells with a
 * leading underscore. `_COLOR_0` already became `instanceColor`, and the
 * transform semantics became the instance matrices.
 */
function readDeclaredInstanceAttributes(json) {
    const declared = new Map();
    const nodes = asRecord$1(json)?.nodes;
    if (!Array.isArray(nodes))
        return declared;
    nodes.forEach((node, nodeIndex) => {
        const attributes = asRecord$1(asRecord$1(asRecord$1(asRecord$1(node)?.extensions)?.[GPU_INSTANCING_EXTENSION])
            ?.attributes);
        if (!attributes)
            return;
        const accessors = new Map();
        for (const [semantic, accessorIndex] of Object.entries(attributes)) {
            if (!semantic.startsWith("_") || semantic === "_COLOR_0")
                continue;
            if (typeof accessorIndex !== "number" || !Number.isInteger(accessorIndex))
                continue;
            accessors.set(semantic, accessorIndex);
        }
        if (accessors.size > 0)
            declared.set(nodeIndex, accessors);
    });
    return declared;
}
async function bindDeclaredInstanceAttributes(parser, declared) {
    const nodes = [];
    for (const [object, reference] of parser.associations) {
        const nodeIndex = reference?.nodes;
        if (typeof nodeIndex !== "number" || !object.isObject3D)
            continue;
        const accessorIndices = declared.get(nodeIndex);
        if (!accessorIndices)
            continue;
        const meshes = collectNodeInstancedMeshes(parser, object);
        if (meshes.length > 0)
            nodes.push({ nodeIndex, meshes, accessorIndices });
    }
    // Resolved while each node was built, so this only reads the parser's cache.
    const sources = new Map();
    const semantics = new Set();
    for (const { accessorIndices } of nodes) {
        for (const [semantic, accessorIndex] of accessorIndices) {
            semantics.add(semantic);
            if (sources.has(accessorIndex))
                continue;
            sources.set(accessorIndex, await parser.getDependency("accessor", accessorIndex));
        }
    }
    const loaded = new Set(sources.values());
    const instancedBySource = new Map();
    const geometriesBySource = new Map();
    for (const { nodeIndex, meshes, accessorIndices } of nodes) {
        for (const mesh of meshes) {
            const usable = new Set();
            for (const [semantic, accessorIndex] of accessorIndices) {
                const count = sources.get(accessorIndex).count;
                if (count >= mesh.count) {
                    usable.add(semantic);
                    continue;
                }
                // glTF requires one value per instance. A shorter accessor would make
                // the draw call read past its buffer, so it is read per vertex instead.
                console.warn(`[XRift Studio] ${GPU_INSTANCING_EXTENSION}のノード${nodeIndex}は${mesh.count}個のインスタンスを描きますが、${semantic}の値は${count}個です。頂点ごとの属性のまま読み込みました。`);
            }
            if (usable.size === 0) {
                keepShortAccessorsPerVertex(mesh, accessorIndices, sources);
                continue;
            }
            const key = `${nodeIndex}:${[...usable].join(",")}`;
            let derived = geometriesBySource.get(mesh.geometry);
            if (!derived)
                geometriesBySource.set(mesh.geometry, (derived = new Map()));
            let geometry = derived.get(key);
            if (!geometry) {
                geometry = shareGeometry(mesh.geometry);
                // Up to r185 three.js wrote every node's instance accessors onto the
                // one geometry these nodes share. Only this node's own belong on its
                // copy.
                for (const [name, attribute] of Object.entries(geometry.attributes)) {
                    if (semantics.has(name) && loaded.has(attribute))
                        geometry.deleteAttribute(name);
                }
                for (const [semantic, accessorIndex] of accessorIndices) {
                    const source = sources.get(accessorIndex);
                    if (!usable.has(semantic)) {
                        geometry.setAttribute(semantic, source);
                        continue;
                    }
                    let attribute = instancedBySource.get(source);
                    if (!attribute) {
                        attribute = toInstancedAttribute(source);
                        instancedBySource.set(source, attribute);
                    }
                    // three.js keeps the glTF spelling for instance attributes and
                    // lower-cases custom vertex attributes (`_AMAT` becomes `_amat`).
                    // A shader may read either spelling. A vertex attribute that already
                    // owns the lower-cased name keeps it.
                    geometry.setAttribute(semantic, attribute);
                    const lowerCased = semantic.toLowerCase();
                    if (lowerCased !== semantic && !geometry.hasAttribute(lowerCased)) {
                        geometry.setAttribute(lowerCased, attribute);
                    }
                }
                derived.set(key, geometry);
            }
            mesh.geometry = geometry;
        }
    }
}
/**
 * Keeps what the warning above says: an accessor too short for the instance
 * count is read per vertex.
 *
 * Up to r185 that is how three.js loaded it and there is nothing to do. From
 * r186 three.js makes it an instanced attribute on a geometry only this Mesh
 * uses, so the accessor is put back there.
 */
function keepShortAccessorsPerVertex(mesh, accessorIndices, sources) {
    for (const [semantic, accessorIndex] of accessorIndices) {
        if (mesh.geometry.getAttribute(semantic) instanceof InstancedBufferAttribute) {
            mesh.geometry.setAttribute(semantic, sources.get(accessorIndex));
        }
    }
}
/**
 * The InstancedMeshes three.js built for one glTF node: the node object itself,
 * or what it grouped for several primitives or for a camera or light on the
 * same node. Child glTF nodes own their instancing and are not entered.
 */
function collectNodeInstancedMeshes(parser, node) {
    if (node.isInstancedMesh)
        return [node];
    const meshes = [];
    for (const child of node.children) {
        const reference = parser.associations.get(child);
        if (typeof reference?.nodes === "number")
            continue;
        for (const candidate of [child, ...child.children]) {
            if (candidate.isInstancedMesh) {
                meshes.push(candidate);
            }
        }
    }
    return meshes;
}
/**
 * A geometry of its own for the instanced Mesh, sharing every buffer.
 *
 * glTF lets several nodes use one mesh, and three.js gives them one geometry.
 * Writing instance attributes onto it would hand one node's values, and its
 * instance count, to every other node, so only the attribute table is copied.
 */
function shareGeometry(source) {
    const geometry = new BufferGeometry$1();
    geometry.name = source.name;
    geometry.index = source.index;
    geometry.attributes = { ...source.attributes };
    geometry.morphAttributes = { ...source.morphAttributes };
    geometry.morphTargetsRelative = source.morphTargetsRelative;
    geometry.groups = source.groups.map((group) => ({ ...group }));
    geometry.drawRange = { ...source.drawRange };
    geometry.boundingBox = source.boundingBox?.clone() ?? null;
    geometry.boundingSphere = source.boundingSphere?.clone() ?? null;
    geometry.userData = source.userData;
    return geometry;
}
/** Shares the accessor's array; an interleaved accessor is copied out once. */
function toInstancedAttribute(source) {
    const interleaved = source.isInterleavedBufferAttribute
        ? source
        : undefined;
    const attribute = new InstancedBufferAttribute(interleaved ? deinterleave(interleaved) : source.array, source.itemSize, source.normalized);
    attribute.name = source.name;
    if (!interleaved)
        attribute.gpuType = source.gpuType;
    return attribute;
}
function deinterleave(source) {
    const { array, stride } = source.data;
    const values = new array.constructor(source.count * source.itemSize);
    for (let index = 0; index < source.count; index += 1) {
        for (let component = 0; component < source.itemSize; component += 1) {
            values[index * source.itemSize + component] =
                array[index * stride + source.offset + component] ?? 0;
        }
    }
    return values;
}
function asRecord$1(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value)
        ? value
        : undefined;
}

/**
 * Runs a behavior graph forward without a renderer, and reports what happens.
 *
 * A graph that unfolds over time is impossible to review by reading it: the
 * author wants to know what happens at 35 seconds, not which node is wired to
 * which. The same dry run answers three separate needs, which is why it lives
 * here instead of inside any one of them:
 *
 * - the Editor's timeline view and its "what will Play do" diagnostics;
 * - the Model visual, which needs the clips a graph starts and when;
 * - the fixtures, which assert ordering and timing without a clock.
 *
 * Randomness is seeded so two runs of the same graph produce the same report.
 */
/**
 * The entry operation each player-driven dry run fires.
 *
 * Spelled out here rather than imported from the trigger module: the dry run
 * sits below it, and the fixtures hold the two tables to each other.
 */
const DRY_RUN_ENTRY_OPERATIONS = {
    interact: "xrift/onInteract",
    grab: "xrift/onGrab",
    release: "xrift/onRelease",
    "use-start": "xrift/onUseStart",
    "use-end": "xrift/onUseEnd",
};
const DEFAULT_HORIZON_SECONDS = 120;
const DEFAULT_STEP_SECONDS = 1 / 30;
const MAX_STEPS = 20000;
/** Small deterministic generator, so a dry run is reproducible. */
function seededRandom(seed) {
    let state = seed >>> 0 || 1;
    return () => {
        state += 0x6d2b79f5;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}
function dryRunInteractivityGraph(extension, options = {}) {
    const horizon = Math.max(0, options.horizonSeconds ?? DEFAULT_HORIZON_SECONDS);
    const step = Math.max(1 / 240, options.stepSeconds ?? DEFAULT_STEP_SECONDS);
    const entries = [];
    /** Timed changes already recorded, so their samples are not recorded again. */
    const timed = [];
    let engine = null;
    const at = () => engine?.currentTime ?? 0;
    const from = () => engine?.activeNodeIndex ?? -1;
    const host = {
        random: seededRandom(options.seed ?? 1),
        startAnimation: (request) => entries.push({
            kind: "animation-start",
            timeSeconds: at(),
            nodeIndex: from(),
            animationIndex: request.animationIndex,
            startTime: request.startTime,
            endTime: request.endTime,
            speed: request.speed,
        }),
        stopAnimation: (request) => entries.push({
            kind: "animation-stop",
            timeSeconds: at(),
            nodeIndex: from(),
            animationIndex: request.animationIndex,
        }),
        beginTimedWrite: (write) => {
            if (!write.target)
                return;
            timed.push({
                target: write.target,
                endsAt: at() + write.durationSeconds,
            });
            entries.push({
                kind: "property",
                timeSeconds: at(),
                nodeIndex: from(),
                target: write.target,
                value: write.to,
                durationSeconds: write.durationSeconds,
            });
        },
        writeProperty: (target, value) => {
            // A timed change is already recorded as one entry spanning its duration;
            // its per-frame samples would otherwise bury the timeline in duplicates.
            const covered = timed.some((entry) => entry.endsAt >= at() - 1e-6 &&
                entry.target.entityId === target.entityId &&
                entry.target.componentId === target.componentId &&
                entry.target.property === target.property);
            if (!covered) {
                entries.push({
                    kind: "property",
                    timeSeconds: at(),
                    nodeIndex: from(),
                    target,
                    value,
                    durationSeconds: 0,
                });
            }
            return true;
        },
        // No `writePointer`: nothing in Studio resolves a glTF Object Model pointer
        // yet, and a dry run that pretended otherwise would predict a Play the
        // author is not going to get. A caller with a resolver passes one in.
        emitEvent: (name) => entries.push({ kind: "event", timeSeconds: at(), nodeIndex: from(), name }),
        log: (entry) => entries.push({
            kind: "log",
            timeSeconds: at(),
            nodeIndex: entry.nodeIndex,
            message: entry.message,
        }),
        ...(options.readProperty ? { readProperty: options.readProperty } : {}),
        ...(options.readPointer ? { readPointer: options.readPointer } : {}),
    };
    engine = new InteractivityEngine(extension, host, options);
    engine.start();
    if (options.entry && options.entry !== "start") {
        engine.runEntry(DRY_RUN_ENTRY_OPERATIONS[options.entry]);
    }
    const needsFrames = engine.usesTick;
    let steps = 0;
    while (engine.currentTime < horizon && steps < MAX_STEPS) {
        steps += 1;
        if (needsFrames) {
            engine.update(Math.min(step, horizon - engine.currentTime));
            continue;
        }
        const next = engine.nextScheduledTime();
        if (next === null)
            break;
        if (next > horizon)
            break;
        // Nothing continuous is running, so the clock can jump straight to the next
        // scheduled moment instead of simulating thousands of empty frames.
        engine.update(Math.max(next - engine.currentTime, 1e-6));
    }
    const truncated = engine.hasPendingWork;
    return {
        entries: [...entries].sort((left, right) => left.timeSeconds - right.timeSeconds),
        issues: engine.getIssues(),
        visitedNodes: engine.getVisitedNodes(),
        trace: engine.getTrace(),
        simulatedSeconds: engine.currentTime,
        truncated,
    };
}

/**
 * How far this runtime implements `KHR_interactivity`, and the timed report a
 * caller can get out of a graph without running a renderer.
 *
 * The behaviour itself lives in `./interactivity/`, which Studio's Play preview
 * and a published world both execute. This module is the classification and the
 * compatibility surface on top of it: the Editor asks here whether an operation
 * will run, and the Model visual asks here which clips a graph starts and when.
 *
 * Input is untrusted published JSON. The graph is never rewritten: an operation
 * this runtime does not implement stays in the canonical JSON and does not run.
 */
/** Operations that need something from the host before they change anything. */
const HOST_DEPENDENT_OPERATIONS = new Set([
    "animation/start",
    "animation/stop",
    "animation/stopAt",
    "event/send",
    "xrift/onInteract",
    // The four `Grabbable` callbacks: the interpreter runs them, but only an
    // Entity that a player can actually pick up ever fires one.
    "xrift/onGrab",
    "xrift/onRelease",
    "xrift/onUseStart",
    "xrift/onUseEnd",
    "xrift/setProperty",
    "xrift/toggleProperty",
]);
/**
 * Operations the interpreter implements that no host implements yet.
 *
 * The glTF Object Model pointer needs a resolver Studio does not have, so a
 * `pointer/*` node still does nothing. Reporting it as unsupported keeps the
 * Editor badge honest: the alternative is a node that claims to work because
 * the interpreter would run it if anything were listening.
 */
const HOST_UNIMPLEMENTED_OPERATIONS = new Set([
    "pointer/get",
    "pointer/set",
    "pointer/interpolate",
]);
function getInteractivityRuntimeSupport(op) {
    if (HOST_UNIMPLEMENTED_OPERATIONS.has(op))
        return "ignored";
    const known = INTERACTIVITY_EXECUTED_OPERATIONS.has(op) ||
        INTERACTIVITY_VALUE_OPERATIONS.has(op);
    if (!known)
        return "ignored";
    return HOST_DEPENDENT_OPERATIONS.has(op) ? "conditional" : "executed";
}
/**
 * Every operation with a fixed classification, for callers that want the table.
 *
 * Derived from the interpreter's own sets so a newly implemented operation
 * cannot be executed while still being reported as unsupported.
 */
Object.freeze(Object.fromEntries([...INTERACTIVITY_EXECUTED_OPERATIONS, ...INTERACTIVITY_VALUE_OPERATIONS].map((op) => [op, getInteractivityRuntimeSupport(op)])));
/**
 * Turns the cues a graph produced into one plan per clip.
 *
 * Three surfaces play these — Studio's Scene View, Studio's Play preview, and
 * the code the compiler writes for a published world — and the rules are the
 * part that has to agree between them. They did not: the reading of "no end
 * time" as a loop is what makes an idle, a flag or a flock behave, and a
 * surface that got it wrong played the clip once and stopped, which looks like
 * the graph being broken rather than a rule being applied differently.
 *
 * The earliest start for a clip wins. Two graphs asking for the same clip is
 * one clip playing, from the first moment either of them asked — a mixer has
 * one action per clip, so there is no second playback to give the later cue.
 */
function planInteractivityAnimationCues(cues) {
    const byIndex = new Map();
    for (const cue of cues) {
        const known = byIndex.get(cue.animationIndex);
        if (known && known.delaySeconds <= cue.delaySeconds)
            continue;
        byIndex.set(cue.animationIndex, {
            index: cue.animationIndex,
            delaySeconds: cue.delaySeconds,
            // A start with no end time runs until something stops it, which on a
            // mixer means looping. A graph that named an end time wants one pass, and
            // so does one the same graph stops later.
            loop: (cue.endTime ?? null) === null && cue.stopSeconds === undefined,
            speed: typeof cue.speed === "number" &&
                Number.isFinite(cue.speed) &&
                cue.speed !== 0
                ? cue.speed
                : 1,
            startTime: typeof cue.startTime === "number" && Number.isFinite(cue.startTime)
                ? Math.max(0, cue.startTime)
                : 0,
        });
    }
    return [...byIndex.values()].sort((left, right) => left.index - right.index);
}
/**
 * Runs the selected graph forward from `event/onStart` and reports the clips.
 *
 * The name is kept from the static walk this replaced, because the Model visual
 * and the Editor both call it. What changed is that the answer now comes from
 * actually running the graph, so a clip started after a wait, inside a loop, or
 * behind a computed condition is reported like any other.
 */
function walkOnStart(value, options = {}) {
    const run = dryRunInteractivityGraph(value, {
        ...(options.horizonSeconds === undefined
            ? {}
            : { horizonSeconds: options.horizonSeconds }),
    });
    const cues = [];
    for (const entry of run.entries) {
        if (entry.kind === "animation-start") {
            cues.push({
                animationIndex: entry.animationIndex,
                delaySeconds: entry.timeSeconds,
                startTime: entry.startTime,
                endTime: entry.endTime,
                speed: entry.speed,
            });
            continue;
        }
        if (entry.kind !== "animation-stop")
            continue;
        // A stop applies to the most recent start of the same clip. Stopping at the
        // moment it starts means the clip never plays, which is how a graph cancels
        // a start it just made rather than leaving a zero-length playback behind.
        for (let index = cues.length - 1; index >= 0; index -= 1) {
            const cue = cues[index];
            if (!cue || cue.animationIndex !== entry.animationIndex)
                continue;
            if (cue.stopSeconds !== undefined)
                continue;
            if (entry.timeSeconds <= cue.delaySeconds) {
                cues.splice(index, 1);
            }
            else {
                cue.stopSeconds = entry.timeSeconds;
            }
            break;
        }
    }
    return {
        cues: cues.sort((left, right) => left.delaySeconds - right.delaySeconds ||
            left.animationIndex - right.animationIndex),
        issues: [...run.issues],
    };
}
/** Animations the graph starts on `event/onStart`, with their delays. */
function getKhrInteractivityOnStartAnimationCues(value) {
    return walkOnStart(value).cues;
}

const XRIFT_STUDIO_RUNTIME_FORMAT = "xrift-studio.runtime";
const XRIFT_STUDIO_RUNTIME_SCHEMA_VERSION = "1.0.0";
const RUNTIME_TERRAIN_SIZE_MIN = 0.5;
const RUNTIME_TERRAIN_SIZE_MAX = 512;
const RUNTIME_TERRAIN_RESOLUTION_MIN = 9;
const RUNTIME_TERRAIN_RESOLUTION_MAX = 257;
const RUNTIME_TERRAIN_HEIGHT_ABSOLUTE_MAX = 256;
/**
 * Validates the runtime boundary before Three.js allocates geometry or reads
 * component fields. In particular, Terrain sample arrays are untrusted when a
 * manifest is loaded from a URL and must not be allowed to request arbitrary
 * buffer sizes.
 */
function isXriftRuntimeManifest(value) {
    if (!isRecord$1(value))
        return false;
    const scenes = value.scenes;
    const assets = value.assets;
    const entryScene = value.entryScene;
    return (value.format === XRIFT_STUDIO_RUNTIME_FORMAT &&
        value.schemaVersion === XRIFT_STUDIO_RUNTIME_SCHEMA_VERSION &&
        value.generator === "xrift-studio" &&
        typeof value.compilerVersion === "string" &&
        typeof value.projectId === "string" &&
        (value.projectKind === "world" || value.projectKind === "item") &&
        typeof entryScene === "string" &&
        isRecord$1(scenes) &&
        isRecord$1(assets) &&
        Object.values(scenes).every(isRuntimeScene) &&
        Object.values(assets).every(isRuntimeAsset) &&
        isRuntimeDecoderPaths(value.decoders) &&
        (value.textFontDirectoryUrl === undefined ||
            typeof value.textFontDirectoryUrl === "string") &&
        isRuntimeScene(scenes[entryScene]));
}
function isRuntimeDecoderPaths(value) {
    if (value === undefined)
        return true;
    if (!isRecord$1(value))
        return false;
    return ((value.ktx2TranscoderPath === undefined ||
        typeof value.ktx2TranscoderPath === "string") &&
        (value.dracoDecoderPath === undefined ||
            typeof value.dracoDecoderPath === "string"));
}
function isRuntimeScene(value) {
    return (isRecord$1(value) &&
        typeof value.id === "string" &&
        typeof value.name === "string" &&
        isStringArray(value.rootEntityIds) &&
        isRecord$1(value.entities) &&
        Object.values(value.entities).every(isRuntimeEntity) &&
        (value.settings === undefined || isRecord$1(value.settings)));
}
function isRuntimeEntity(value) {
    return (isRecord$1(value) &&
        typeof value.id === "string" &&
        typeof value.name === "string" &&
        (value.parentId === null || typeof value.parentId === "string") &&
        isStringArray(value.children) &&
        typeof value.enabled === "boolean" &&
        isRuntimeTransform(value.transform) &&
        Array.isArray(value.components) &&
        value.components.every(isRuntimeComponent));
}
function isRuntimeTransform(value) {
    return (isRecord$1(value) &&
        isFiniteTuple(value.position, 3) &&
        isFiniteTuple(value.rotation, 3) &&
        isFiniteTuple(value.scale, 3));
}
function isRuntimeComponent(value) {
    if (!isRecord$1(value) ||
        typeof value.id !== "string" ||
        typeof value.type !== "string" ||
        typeof value.enabled !== "boolean") {
        return false;
    }
    if (value.type !== "mesh")
        return true;
    return (isRuntimeGeometry(value.geometry) &&
        Array.isArray(value.materialBindings) &&
        value.materialBindings.every(isRuntimeMaterialBinding) &&
        typeof value.castShadow === "boolean" &&
        typeof value.receiveShadow === "boolean" &&
        (value.collisionOnly === undefined ||
            typeof value.collisionOnly === "boolean"));
}
function isRuntimeGeometry(value) {
    if (!isRecord$1(value) || typeof value.kind !== "string")
        return false;
    if (value.kind === "primitive") {
        return (["box", "sphere", "cylinder", "cone", "plane"].includes(value.primitive) &&
            (value.cylinder === undefined ||
                isXriftCylinderGeometryOptions(value.cylinder)));
    }
    if (value.kind === "model")
        return typeof value.assetId === "string";
    if (value.kind === "extrude") {
        return isXriftExtrudeProfile(value);
    }
    if (value.kind !== "terrain")
        return false;
    return (isRuntimeTerrainSize(value.width) &&
        isRuntimeTerrainSize(value.depth) &&
        isRuntimeTerrainResolution(value.resolution) &&
        Array.isArray(value.heights) &&
        value.heights.length === value.resolution * value.resolution &&
        value.heights.every(isRuntimeTerrainHeight) &&
        (value.holes === undefined ||
            (Array.isArray(value.holes) &&
                value.holes.length === (value.resolution - 1) * (value.resolution - 1) &&
                value.holes.every((hole) => typeof hole === "boolean"))));
}
function isRuntimeMaterialBinding(value) {
    return (isRecord$1(value) &&
        typeof value.slot === "string" &&
        typeof value.materialAssetId === "string" &&
        (value.sourceNodeIndex === undefined || Number.isInteger(value.sourceNodeIndex)));
}
function isRuntimeAsset(value) {
    if (!isRecord$1(value) ||
        typeof value.id !== "string" ||
        typeof value.name !== "string" ||
        typeof value.kind !== "string") {
        return false;
    }
    switch (value.kind) {
        case "model":
            return typeof value.url === "string" && Number.isFinite(value.scale);
        case "texture":
        case "skybox":
        case "audio":
        case "font":
            return typeof value.url === "string";
        case "material":
        case "particle":
            return isRecord$1(value.properties);
        case "interactivity":
            return isRecord$1(value.extension);
        default:
            return false;
    }
}
function isRuntimeTerrainSize(value) {
    return (typeof value === "number" &&
        Number.isFinite(value) &&
        value >= RUNTIME_TERRAIN_SIZE_MIN &&
        value <= RUNTIME_TERRAIN_SIZE_MAX);
}
function isRuntimeTerrainResolution(value) {
    return (typeof value === "number" &&
        Number.isInteger(value) &&
        value >= RUNTIME_TERRAIN_RESOLUTION_MIN &&
        value <= RUNTIME_TERRAIN_RESOLUTION_MAX);
}
function isRuntimeTerrainHeight(value) {
    return (typeof value === "number" &&
        Number.isFinite(value) &&
        Math.abs(value) <= RUNTIME_TERRAIN_HEIGHT_ABSOLUTE_MAX);
}
function isStringArray(value) {
    return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}
function isFiniteTuple(value, length) {
    return (Array.isArray(value) &&
        value.length === length &&
        value.every((entry) => typeof entry === "number" && Number.isFinite(entry)));
}
function isRecord$1(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

const {AdditiveBlending,AmbientLight: AmbientLight$1,BackSide: BackSide$1,BoxGeometry: BoxGeometry$1,BufferGeometry,ClampToEdgeWrapping,Color: Color$1,ConeGeometry,CylinderGeometry,DirectionalLight,DoubleSide,EquirectangularReflectionMapping: EquirectangularReflectionMapping$1,Float32BufferAttribute,Group: Group$1,HemisphereLight,LoadingManager,Mesh: Mesh$1,MeshBasicMaterial,MeshStandardMaterial,MirroredRepeatWrapping,MultiplyBlending,NoColorSpace,NormalBlending,PlaneGeometry,PointLight,RectAreaLight,RepeatWrapping,SphereGeometry: SphereGeometry$1,SpotLight,ShaderMaterial: ShaderMaterial$1,SRGBColorSpace: SRGBColorSpace$1,SubtractiveBlending,Texture,TextureLoader,UVMapping} = await importShared('three');
const DEFAULT_KTX2_TRANSCODER_PATH = "https://cdn.jsdelivr.net/gh/pmndrs/drei-assets@master/basis/";
const DEFAULT_DRACO_DECODER_PATH = "https://www.gstatic.com/draco/versioned/decoders/1.5.7/";
class XriftThreeLoader {
  constructor(options = {}) {
    this.options = options;
    this.assetBaseUrl = options.assetBaseUrl;
    this.manager = options.manager ?? new LoadingManager();
    this.renderer = options.renderer;
  }
  async load(input) {
    if (typeof input !== "string" && !(input instanceof URL)) {
      return this.parse(input);
    }
    const manifestUrl = resolveUrl(String(input));
    const response = await fetch(manifestUrl);
    if (!response.ok) {
      throw new Error(`xrift-studio runtime manifest could not be loaded (${response.status})`);
    }
    const manifest = await response.json();
    return this.parse(manifest, manifestUrl);
  }
  async parse(input, manifestUrl) {
    if (!isXriftRuntimeManifest(input)) {
      throw new Error("Unsupported xrift-studio runtime manifest");
    }
    const manifest = input;
    const entryScene = manifest.scenes[manifest.entryScene];
    if (!entryScene)
      throw new Error("Runtime entry scene is missing");
    const diagnostics = [];
    const assetBase = this.resolveAssetBase(manifestUrl);
    const ktx2TranscoderPath = this.resolveDecoderPath("ktx2", manifest, assetBase);
    const dracoDecoderPath = this.resolveDecoderPath("draco", manifest, assetBase);
    const textFontDirectoryUrl = manifest.textFontDirectoryUrl ? new URL(manifest.textFontDirectoryUrl, assetBase).toString() : void 0;
    const fontUrlsByAssetId = new Map(Object.values(manifest.assets).flatMap((asset) => asset.kind === "font" ? [[asset.id, new URL(asset.url, assetBase).toString()]] : []));
    const assets = Object.values(manifest.assets);
    const modelAssets = assets.filter((asset) => asset.kind === "model");
    const textureAssets = assets.filter((asset) => asset.kind === "texture" || asset.kind === "skybox");
    const shaderDataAssetIds = classicShaderDataTextureAssetIds(manifest);
    const shaderDataAssets = textureAssets.filter((asset) => asset.kind === "skybox" && asset.sourceFormat === "exr" && shaderDataAssetIds.has(asset.id));
    const [modelEntries, textureEntries, shaderDataEntries] = await Promise.all([
      Promise.all(modelAssets.map(async (asset) => [
        asset.id,
        await this.loadModel(asset, assetBase, dracoDecoderPath)
      ])),
      Promise.all(textureAssets.map(async (asset) => [
        asset.id,
        await this.loadTexture(asset, assetBase, ktx2TranscoderPath)
      ])),
      Promise.all(shaderDataAssets.map(async (asset) => [
        asset.id,
        await new XriftClassicShaderDataTextureLoader(this.manager).loadAsync(new URL(asset.url, assetBase).toString())
      ]))
    ]);
    const models = new Map(modelEntries);
    const textures = new Map(textureEntries);
    const { materials, classicShaders } = this.createMaterials(
      manifest,
      textures,
      // An EXR read as shader data keeps the precision its file stores, which
      // the environment copy of the same Asset does not.
      new Map([...textureEntries, ...shaderDataEntries]),
      diagnostics
    );
    const entities = /* @__PURE__ */ new Map();
    const animations = [];
    const animationClipsByEntity = /* @__PURE__ */ new Map();
    const interactionAnimationCuesByEntity = /* @__PURE__ */ new Map();
    const springBones = [];
    const spawnPoints = /* @__PURE__ */ new Map();
    const spawnPointByEntity = /* @__PURE__ */ new Map();
    for (const entity of Object.values(entryScene.entities)) {
      const group = new Group$1();
      group.name = entity.name;
      group.visible = entity.enabled;
      group.userData.xriftStudioEntityId = entity.id;
      group.position.fromArray(entity.transform.position);
      group.rotation.fromArray([...entity.transform.rotation, "XYZ"]);
      group.scale.fromArray(entity.transform.scale);
      entities.set(entity.id, group);
    }
    for (const entity of Object.values(entryScene.entities)) {
      const group = entities.get(entity.id);
      if (!group)
        continue;
      const parent = entity.parentId ? entities.get(entity.parentId) : void 0;
      (parent ?? null)?.add(group);
    }
    const root = new Group$1();
    root.name = entryScene.name;
    root.userData.xriftStudioSceneId = entryScene.id;
    for (const rootId of entryScene.rootEntityIds) {
      const entity = entities.get(rootId);
      if (entity)
        root.add(entity);
    }
    for (const entity of Object.values(entryScene.entities)) {
      const group = entities.get(entity.id);
      if (!group)
        continue;
      for (const component of entity.components) {
        const collisionOnly = !component.enabled && component.type === "mesh" && component.collisionOnly === true;
        const keepDisabled = component.type === "light" || component.type === "audio-source";
        if (!component.enabled && !collisionOnly && !keepDisabled)
          continue;
        const object = this.createComponentObject({
          component,
          entity,
          manifest,
          textFontDirectoryUrl,
          fontUrlsByAssetId,
          models,
          materials,
          classicShaders,
          textures,
          animations,
          animationClipsByEntity,
          interactionAnimationCuesByEntity,
          springBones,
          diagnostics
        });
        if (object) {
          if (collisionOnly) {
            object.visible = false;
            object.userData.xriftCollisionOnlyMesh = true;
          }
          group.add(object);
          const isPlayerSpawnPoint = component.type === "spawn-point" && component.target === "player" || isRuntimeSpawnPointComponent(component) && component.properties.target !== "item-preview";
          if (isPlayerSpawnPoint) {
            const list = spawnPointByEntity.get(entity.id) ?? [];
            list.push({ id: component.id, object });
            spawnPointByEntity.set(entity.id, list);
          }
        }
      }
      const billboardWrapper = group.children.find((child) => child.userData.xriftRuntimeBillboardY === true);
      if (billboardWrapper) {
        for (const child of [...group.children]) {
          if (child === billboardWrapper)
            continue;
          billboardWrapper.add(child);
        }
      }
    }
    const visitedSpawnEntities = /* @__PURE__ */ new Set();
    const collectSpawnPoints = (entityId, ancestorEnabled) => {
      if (visitedSpawnEntities.has(entityId))
        return;
      visitedSpawnEntities.add(entityId);
      const entity = entryScene.entities[entityId];
      if (!entity)
        return;
      const enabled = ancestorEnabled && entity.enabled;
      if (!enabled)
        return;
      for (const entry of spawnPointByEntity.get(entity.id) ?? []) {
        spawnPoints.set(entry.id, entry.object);
      }
      for (const childId of entity.children) {
        collectSpawnPoints(childId, enabled);
      }
    };
    for (const rootId of entryScene.rootEntityIds) {
      collectSpawnPoints(rootId, true);
    }
    attachMToonOutlines(root);
    return {
      root,
      assetBaseUrl: assetBase,
      animations,
      animationClipsByEntity,
      interactionAnimationCuesByEntity,
      springBones,
      entities,
      spawnPoints,
      textures,
      diagnostics,
      manifest
    };
  }
  resolveAssetBase(manifestUrl) {
    if (this.assetBaseUrl)
      return new URL(this.assetBaseUrl, browserBaseUrl());
    if (manifestUrl)
      return new URL(".", resolveUrl(String(manifestUrl)));
    return browserBaseUrl();
  }
  /**
   * Decoder directory for one compressed format.
   *
   * Caller options win, then the directory the manifest says the world ships
   * itself, and only then the public default. A published world cannot reach a
   * CDN, so a manifest that names its own files must never be overridden by
   * the default.
   */
  resolveDecoderPath(kind, manifest, assetBase) {
    const option = kind === "ktx2" ? this.options.ktx2TranscoderPath : this.options.dracoDecoderPath;
    if (option)
      return option;
    const declared = kind === "ktx2" ? manifest.decoders?.ktx2TranscoderPath : manifest.decoders?.dracoDecoderPath;
    if (declared)
      return new URL(declared, assetBase).toString();
    return kind === "ktx2" ? DEFAULT_KTX2_TRANSCODER_PATH : DEFAULT_DRACO_DECODER_PATH;
  }
  async loadModel(asset, assetBase, dracoDecoderPath) {
    const url = new URL(asset.url, assetBase).toString();
    if (asset.sourceFormat === "obj") {
      const root = await new OBJLoader(this.manager).loadAsync(url);
      root.scale.multiplyScalar(asset.scale);
      return {
        root,
        animations: [],
        interactionAnimationCues: [],
        sourceMaterials: /* @__PURE__ */ new Map()
      };
    }
    const loader = registerGltfInstanceAttributes(new GLTFLoader(this.manager));
    const isVrm = asset.sourceFormat === "vrm" || /\.vrm(?:[?#]|$)/i.test(asset.url);
    if (isVrm) {
      loader.register((parser) => {
        const plugin = new VRMLoaderPlugin(parser);
        plugin.mtoonMaterialPlugin.v0CompatShade = Boolean(parser.json.extensions?.VRM);
        return plugin;
      });
    }
    const dracoLoader = new DRACOLoader(this.manager).setDecoderPath(dracoDecoderPath);
    loader.setDRACOLoader(dracoLoader);
    if (asset.openBrush?.renderer === "three-icosa") {
      const { createOpenBrushMaterialExtension } = await __vitePreload(async () => { const { createOpenBrushMaterialExtension } = await import('./material-extension-B6eTOc1Y.js');return { createOpenBrushMaterialExtension }},true              ?[]:void 0);
      loader.register((parser) => createOpenBrushMaterialExtension(parser, asset.openBrush.brushBaseUrl));
    }
    let gltf;
    try {
      gltf = await loader.loadAsync(url);
    } finally {
      dracoLoader.dispose();
    }
    const vrm = gltf.userData.vrm;
    if (vrm) {
      const vrmUtils = VRMUtils;
      vrmUtils.rotateVRM0(vrm);
      vrm.materials?.forEach((material) => material.update?.(0));
    }
    if (isVrm) {
      removeNativeMToonOutlines(gltf.scene);
      prepareVrmSpringBones(gltf.scene, gltf.userData.vrmSpringBoneManager);
    }
    tagSourceMaterialIndices(gltf);
    stampObjectTimeUniforms(gltf.scene);
    gltf.scene.scale.multiplyScalar(asset.scale);
    return {
      root: gltf.scene,
      animations: gltf.animations,
      interactionAnimationCues: getKhrInteractivityOnStartAnimationCues(gltf.parser.json?.extensions?.KHR_interactivity),
      sourceMaterials: collectSourceMaterials(gltf.scene)
    };
  }
  async loadTexture(asset, assetBase, ktx2TranscoderPath) {
    const url = new URL(asset.url, assetBase).toString();
    const texture = asset.kind === "texture" && asset.sourceFormat === "ktx2" ? await this.loadKtx2Texture(url, ktx2TranscoderPath) : asset.kind === "skybox" && asset.sourceFormat === "hdr" ? await new RGBELoader(this.manager).loadAsync(url) : asset.kind === "skybox" && asset.sourceFormat === "exr" ? await new EXRLoader(this.manager).loadAsync(url) : await new TextureLoader(this.manager).loadAsync(url);
    texture.flipY = asset.flipY;
    if (asset.kind === "texture") {
      if (asset.colorSpace !== "linear")
        texture.colorSpace = SRGBColorSpace$1;
      texture.wrapS = runtimeTextureWrapping(asset.sampler.wrapS);
      texture.wrapT = runtimeTextureWrapping(asset.sampler.wrapT);
    } else {
      if (asset.sourceFormat === "image")
        texture.colorSpace = SRGBColorSpace$1;
      texture.mapping = EquirectangularReflectionMapping$1;
    }
    texture.needsUpdate = true;
    return texture;
  }
  async loadKtx2Texture(url, ktx2TranscoderPath) {
    if (!this.renderer) {
      throw new Error("KTX2 texture loading requires XriftThreeLoaderOptions.renderer");
    }
    const loader = new KTX2Loader(this.manager).setTranscoderPath(ktx2TranscoderPath).detectSupport(this.renderer);
    try {
      return await loader.loadAsync(url);
    } finally {
      loader.dispose();
    }
  }
  createMaterials(manifest, textures, shaderTextures, diagnostics) {
    const materials = /* @__PURE__ */ new Map();
    const classicShaders = /* @__PURE__ */ new Map();
    for (const asset of Object.values(manifest.assets)) {
      if (asset.kind !== "material")
        continue;
      if (asset.shader?.kind === "classic-r3f") {
        const factory = createRuntimeClassicShaderFactory(asset.shader, shaderTextures, diagnostics, asset.id, asset.name);
        classicShaders.set(asset.id, factory);
        materials.set(asset.id, factory(""));
        continue;
      }
      const properties = asset.properties;
      if (asRecord(asRecord(properties.extensions)?.VRMC_materials_mtoon) && asset.shader?.kind !== "openbrush") {
        const material2 = createRuntimeMToonMaterial(properties, textures, diagnostics, asset.id);
        material2.name = asset.name;
        materials.set(asset.id, material2);
        continue;
      }
      const pbr = asRecord(properties.pbrMetallicRoughness);
      const baseColor = asNumberArray(pbr?.baseColorFactor, 4) ?? [1, 1, 1, 1];
      const [red = 1, green = 1, blue = 1, alpha = 1] = baseColor;
      const alphaMode = properties.alphaMode === "MASK" || properties.alphaMode === "BLEND" ? properties.alphaMode : "OPAQUE";
      const blendMode = properties.blending === "additive" || properties.blending === "multiply" || properties.blending === "subtractive" ? properties.blending : "normal";
      const blending = blendMode === "additive" ? AdditiveBlending : blendMode === "multiply" ? MultiplyBlending : blendMode === "subtractive" ? SubtractiveBlending : NormalBlending;
      const transparent = alphaMode === "BLEND" || blendMode !== "normal";
      const depthWrite = properties.depthWrite === "on" ? true : properties.depthWrite === "off" ? false : !transparent;
      const commonParameters = {
        color: new Color$1(red, green, blue),
        opacity: alphaMode === "OPAQUE" ? 1 : alpha,
        transparent,
        depthWrite,
        blending,
        alphaTest: alphaMode === "MASK" ? typeof properties.alphaCutoff === "number" ? properties.alphaCutoff : 0.5 : 0,
        alphaToCoverage: properties.alphaToCoverage === true,
        ...properties.doubleSided === true ? { side: DoubleSide } : {}
      };
      const material = asRecord(properties.extensions)?.KHR_materials_unlit !== void 0 ? new MeshBasicMaterial(commonParameters) : new MeshStandardMaterial({
        ...commonParameters,
        metalness: typeof pbr?.metallicFactor === "number" ? pbr.metallicFactor : 1,
        roughness: typeof pbr?.roughnessFactor === "number" ? pbr.roughnessFactor : 1
      });
      const baseColorTexture = asRecord(pbr?.baseColorTexture);
      const resolveTexture = (textureInfo, colorSpace = "linear") => {
        const textureId = textureInfo?.textureAssetId;
        if (typeof textureId !== "string" || !textureInfo)
          return null;
        const sourceTexture = textures.get(textureId);
        const resolved = sourceTexture ? configureMaterialTexture(sourceTexture, textureInfo) : null;
        if (resolved) {
          resolved.colorSpace = colorSpace === "srgb" ? SRGBColorSpace$1 : NoColorSpace;
        } else {
          diagnostics.push({
            severity: "warning",
            code: "texture-not-loaded",
            message: `Material texture could not be loaded: ${textureId}`,
            assetId: asset.id
          });
        }
        return resolved;
      };
      material.map = resolveTexture(baseColorTexture, "srgb");
      const opacityTexture = asRecord(properties.opacityTexture);
      const alphaMap = resolveTexture(opacityTexture, "linear");
      if (alphaMap) {
        material.alphaMap = alphaMap;
        const opacityChannel = properties.opacityChannel === "r" || properties.opacityChannel === "g" || properties.opacityChannel === "b" || properties.opacityChannel === "a" ? properties.opacityChannel : "a";
        if (opacityChannel !== "g") {
          material.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace("#include <alphamap_fragment>", `#ifdef USE_ALPHAMAP
 diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).${opacityChannel};
#endif`);
          };
          material.customProgramCacheKey = () => `xrift-opacity-${opacityChannel}`;
        }
      }
      if (material instanceof MeshBasicMaterial) {
        material.name = asset.name;
        materials.set(asset.id, material);
        continue;
      }
      const metallicRoughnessTexture = asRecord(pbr?.metallicRoughnessTexture);
      const resolvedMetallicRoughness = resolveTexture(metallicRoughnessTexture, "linear");
      material.metalnessMap = resolvedMetallicRoughness;
      material.roughnessMap = resolvedMetallicRoughness;
      const normalTexture = asRecord(properties.normalTexture);
      material.normalMap = resolveTexture(normalTexture, "linear");
      if (typeof normalTexture?.scale === "number") {
        material.normalScale.set(normalTexture.scale, normalTexture.scale);
      }
      const occlusionTexture = asRecord(properties.occlusionTexture);
      material.aoMap = resolveTexture(occlusionTexture, "linear");
      if (typeof occlusionTexture?.strength === "number") {
        material.aoMapIntensity = occlusionTexture.strength;
      }
      material.emissiveMap = resolveTexture(asRecord(properties.emissiveTexture), "srgb");
      const emissive = asNumberArray(properties.emissiveFactor, 3);
      if (emissive) {
        const [red2 = 0, green2 = 0, blue2 = 0] = emissive;
        material.emissive = new Color$1(red2, green2, blue2);
      }
      const emissiveStrength = asRecord(asRecord(properties.extensions)?.KHR_materials_emissive_strength)?.emissiveStrength;
      if (typeof emissiveStrength === "number" && Number.isFinite(emissiveStrength)) {
        material.emissiveIntensity = emissiveStrength;
      }
      material.name = asset.name;
      materials.set(asset.id, material);
    }
    return { materials, classicShaders };
  }
  createComponentObject(input) {
    const { component } = input;
    if (component.type === "mesh") {
      if (component.geometry.kind === "primitive") {
        const material = component.geometry.primitive === "plane" ? runtimeDoubleSidedMToonMaterial(component, input) : runtimeAuthoredSurfaceMaterial(component, input);
        const mesh = new Mesh$1(createPrimitiveGeometry(component.geometry.primitive, component.geometry.cylinder), material ?? new MeshStandardMaterial({ color: 12568533 }));
        applyClassicShaderMeshState(mesh, material);
        mesh.castShadow = component.castShadow;
        mesh.receiveShadow = component.receiveShadow;
        mesh.userData.xriftStudioComponentId = component.id;
        if (component.maxDistance !== void 0) {
          mesh.userData.xriftRuntimeMaxDistance = component.maxDistance;
        }
        return mesh;
      }
      if (component.geometry.kind === "extrude") {
        const material = runtimeAuthoredSurfaceMaterial(component, input);
        const mesh = new Mesh$1(createXriftExtrudeGeometry({ points: component.geometry.points, depth: component.geometry.depth }), material ?? new MeshStandardMaterial({ color: 12568533 }));
        applyClassicShaderMeshState(mesh, material);
        mesh.castShadow = component.castShadow;
        mesh.receiveShadow = component.receiveShadow;
        mesh.userData.xriftStudioComponentId = component.id;
        if (component.maxDistance !== void 0) {
          mesh.userData.xriftRuntimeMaxDistance = component.maxDistance;
        }
        return mesh;
      }
      if (component.geometry.kind === "terrain") {
        const material = runtimeDoubleSidedMToonMaterial(component, input);
        const mesh = new Mesh$1(createTerrainGeometry(component.geometry), material ?? new MeshStandardMaterial({ color: 7048782 }));
        applyClassicShaderMeshState(mesh, material);
        mesh.castShadow = component.castShadow;
        mesh.receiveShadow = component.receiveShadow;
        mesh.userData.xriftStudioComponentId = component.id;
        if (component.maxDistance !== void 0) {
          mesh.userData.xriftRuntimeMaxDistance = component.maxDistance;
        }
        return mesh;
      }
      const loaded = input.models.get(component.geometry.assetId);
      if (!loaded) {
        input.diagnostics.push({
          severity: "error",
          code: "model-not-loaded",
          message: `Model could not be loaded: ${component.geometry.assetId}`,
          entityId: input.entity.id,
          componentId: component.id,
          assetId: component.geometry.assetId
        });
        return null;
      }
      const instance = selectRuntimeSourceNode(clone(loaded.root), component.geometry.sourceNodeIndex);
      applyModelMaterials(instance, loaded, component, input.manifest, input.materials, input.classicShaders, input.textures);
      applyModelPose(instance, component);
      const springBones = bindVrmSpringBones(loaded.root, instance);
      if (springBones)
        input.springBones.push(springBones);
      instance.traverse((object) => {
        if (object instanceof Mesh$1) {
          object.castShadow = component.castShadow;
          object.receiveShadow = component.receiveShadow;
        }
      });
      input.animations.push(...loaded.animations);
      if (loaded.animations.length > 0) {
        input.animationClipsByEntity.set(input.entity.id, [
          ...input.animationClipsByEntity.get(input.entity.id) ?? [],
          ...loaded.animations
        ]);
      }
      if (loaded.interactionAnimationCues.length > 0) {
        input.interactionAnimationCuesByEntity.set(input.entity.id, loaded.interactionAnimationCues);
      }
      instance.userData.xriftStudioComponentId = component.id;
      if (component.maxDistance !== void 0) {
        instance.userData.xriftRuntimeMaxDistance = component.maxDistance;
      }
      return instance;
    }
    if (component.type === "vegetation-wind")
      return null;
    if (component.type === "light")
      return createLight(component, input.textures);
    if (component.type === "text") {
      const background = component.background ?? DEFAULT_TEXT_BACKGROUND;
      const backgroundTexture = background.mode === "texture" && background.textureAssetId ? input.textures.get(background.textureAssetId) ?? null : null;
      if (background.mode === "texture" && !backgroundTexture) {
        input.diagnostics.push({
          severity: "warning",
          code: "text-background-texture-missing",
          message: `Text background texture could not be loaded: ${background.textureAssetId ?? "(unset)"}`,
          entityId: input.entity.id,
          componentId: component.id,
          ...background.textureAssetId ? { assetId: background.textureAssetId } : {}
        });
      }
      const panel = new XriftTextPanelObject();
      const fontAssetId = component.fontAssetId;
      const fontUrl = fontAssetId ? input.fontUrlsByAssetId.get(fontAssetId) : void 0;
      if (fontAssetId && !fontUrl) {
        input.diagnostics.push({
          severity: "warning",
          code: "text-font-asset-missing",
          message: `Text font asset could not be resolved: ${fontAssetId}`,
          entityId: input.entity.id,
          componentId: component.id,
          assetId: fontAssetId
        });
      }
      const textConfig = runtimeTextPanelConfig(component, input.textFontDirectoryUrl, fontUrl);
      panel.update(textConfig, backgroundTexture);
      panel.userData.xriftStudioComponentId = component.id;
      panel.userData.xriftRuntimeTextConfig = textConfig;
      panel.userData.xriftRuntimeTextBackgroundTexture = backgroundTexture;
      return panel;
    }
    if (component.type === "image") {
      const textureAssetId = component.textureAssetId;
      const texture = textureAssetId ? input.textures.get(textureAssetId) ?? null : null;
      if (textureAssetId && !texture) {
        input.diagnostics.push({
          severity: "warning",
          code: "image-texture-missing",
          message: `Image texture could not be loaded: ${textureAssetId}`,
          entityId: input.entity.id,
          componentId: component.id,
          assetId: textureAssetId
        });
      }
      const quad = new XriftImageQuadObject();
      const imageConfig = runtimeImageQuadConfig(component);
      quad.update(imageConfig, texture, false);
      quad.userData.xriftStudioComponentId = component.id;
      quad.userData.xriftRuntimeImageConfig = imageConfig;
      quad.userData.xriftRuntimeImageTexture = texture;
      return quad;
    }
    if (component.type === "xrift-component" && component.schemaId !== "xrift.spawn-point") {
      if (isRuntimeOfficialWrapperComponent(component.schemaId) || isRuntimeOfficialLeafComponent(component.schemaId)) {
        return null;
      }
      if (component.schemaId === "xrift.skybox") {
        return createRuntimeSkyboxComponent(component);
      }
      if (component.schemaId === "xrift.mirror") {
        if (this.options.deferMirrorRendering) {
          const anchor = new Group$1();
          anchor.userData.xriftStudioComponentId = component.id;
          anchor.userData.xriftMirrorProps = component.properties;
          return anchor;
        }
        return createRuntimeMirrorComponent(component);
      }
      if (component.schemaId === "xrift.billboard-y") {
        return createRuntimeBillboardComponent(component);
      }
    }
    if (isRuntimeSpawnPointComponent(component)) {
      const marker = new Group$1();
      const properties = component.properties;
      const position = asNumberArray(properties.position, 3) ?? [0, 0, 0];
      const yaw = typeof properties.yaw === "number" && Number.isFinite(properties.yaw) ? properties.yaw : 0;
      marker.name = `spawn-point:${component.id}`;
      marker.position.fromArray(position);
      marker.rotation.y = yaw * Math.PI / 180;
      marker.userData.xriftStudioComponentId = component.id;
      marker.userData.xriftStudioComponent = component;
      marker.userData.xriftRuntimeSpawnPoint = true;
      return marker;
    }
    if (component.type === "spawn-point" || component.type === "collider" || component.type === "rigid-body") {
      const marker = new Group$1();
      marker.name = `${component.type}:${component.id}`;
      marker.userData.xriftStudioComponentId = component.id;
      marker.userData.xriftStudioComponent = component;
      return marker;
    }
    input.diagnostics.push({
      severity: "warning",
      code: "component-three-adapter-missing",
      message: `Three.js adapter is not implemented for ${component.type}`,
      entityId: input.entity.id,
      componentId: component.id
    });
    return null;
  }
}
const RUNTIME_OFFICIAL_SKYBOX_VERTEX_SHADER = `
varying vec3 vWorldPosition;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPosition.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const RUNTIME_OFFICIAL_SKYBOX_FRAGMENT_SHADER = `
uniform vec3 topColor;
uniform vec3 bottomColor;
uniform float offset;
uniform float exponent;
varying vec3 vWorldPosition;
void main() {
  float h = normalize(vWorldPosition + offset).y;
  float t = max(pow(max(h, 0.0), max(exponent, 0.01)), 0.0);
  gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
}
`;
const RUNTIME_OFFICIAL_MIRROR_VERTEX_SHADER = `
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;
void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPos.xyz;
  vWorldNormal = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const RUNTIME_OFFICIAL_MIRROR_FRAGMENT_SHADER = `
uniform vec3 baseColor;
uniform vec3 edgeColor;
uniform float fresnelPower;
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;
void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPosition);
  float fresnel = pow(1.0 - max(dot(viewDir, vWorldNormal), 0.0), fresnelPower);
  vec3 color = mix(baseColor, edgeColor, fresnel);
  gl_FragColor = vec4(color, 1.0);
}
`;
function createRuntimeSkyboxComponent(component) {
  const properties = component.properties;
  const topColor = colorNumberOr(properties.topColor, 8900331);
  const bottomColor = colorNumberOr(properties.bottomColor, 16777215);
  const offset = runtimeNumberOr(properties.offset, 0, -1e3);
  const exponent = runtimeNumberOr(properties.exponent, 1, 0.01);
  const material = new ShaderMaterial$1({
    vertexShader: RUNTIME_OFFICIAL_SKYBOX_VERTEX_SHADER,
    fragmentShader: RUNTIME_OFFICIAL_SKYBOX_FRAGMENT_SHADER,
    uniforms: {
      topColor: { value: new Color$1(topColor) },
      bottomColor: { value: new Color$1(bottomColor) },
      offset: { value: offset },
      exponent: { value: exponent }
    },
    side: BackSide$1,
    depthWrite: false
  });
  const mesh = new Mesh$1(new SphereGeometry$1(500, 32, 15), material);
  mesh.name = `skybox:${component.id}`;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.userData.xriftStudioComponentId = component.id;
  mesh.userData.xriftRuntimeSkybox = true;
  mesh.userData[XRIFT_SCENE_SKYBOX_USER_DATA_KEY] = true;
  return mesh;
}
function createRuntimeMirrorComponent(component) {
  const properties = component.properties;
  const size = asNumberArray(properties.size, 2) ?? [8, 5];
  const color = colorNumberOr(properties.color, 13421772);
  const textureResolution = Math.max(64, Math.min(2048, Math.round(runtimeNumberOr(properties.textureResolution, 512, 1))));
  const maxSize = Math.max(size[0] ?? 1, size[1] ?? 1, 1e-3);
  const textureWidth = Math.max(1, Math.round((size[0] ?? 1) / maxSize * textureResolution));
  const textureHeight = Math.max(1, Math.round((size[1] ?? 1) / maxSize * textureResolution));
  const reflector = new Reflector(new PlaneGeometry(size[0], size[1]), {
    clipBias: 3e-3,
    textureWidth,
    textureHeight,
    color,
    multisample: 0
  });
  reflector.name = `mirror-reflector:${component.id}`;
  reflector.userData.xriftStudioComponentId = component.id;
  reflector.userData.xriftRuntimeMirror = reflector;
  const fallback = new Mesh$1(new PlaneGeometry(size[0], size[1]), new ShaderMaterial$1({
    vertexShader: RUNTIME_OFFICIAL_MIRROR_VERTEX_SHADER,
    fragmentShader: RUNTIME_OFFICIAL_MIRROR_FRAGMENT_SHADER,
    uniforms: {
      baseColor: { value: new Color$1(color) },
      edgeColor: { value: new Color$1(16777215) },
      fresnelPower: { value: 3 }
    }
  }));
  fallback.name = `mirror-fallback:${component.id}`;
  fallback.visible = false;
  fallback.userData.xriftRuntimeMirrorFallback = true;
  const group = new Group$1();
  group.name = `mirror:${component.id}`;
  group.add(reflector, fallback);
  group.userData.xriftStudioComponentId = component.id;
  group.userData.xriftRuntimeMirror = reflector;
  group.userData.xriftRuntimeMirrorFallback = fallback;
  group.userData.xriftRuntimeMirrorAdvanceFrame = installMirrorReflectionInterval(reflector, runtimeNumberOr(properties.reflectionInterval, 2, 1));
  group.userData.xriftRuntimeMirrorLodDistance = runtimeNumberOr(properties.lodDistance, 10, 0);
  applyRuntimeComponentTransform(group, properties);
  return group;
}
function createRuntimeBillboardComponent(component) {
  const group = new Group$1();
  group.name = `billboard-y:${component.id}`;
  group.userData.xriftStudioComponentId = component.id;
  group.userData.xriftRuntimeBillboardY = true;
  applyRuntimeComponentTransform(group, component.properties);
  return group;
}
function applyRuntimeComponentTransform(object, properties) {
  const position = asNumberArray(properties.position, 3);
  const rotation = asNumberArray(properties.rotation, 3);
  if (position)
    object.position.fromArray(position);
  if (rotation)
    object.rotation.fromArray(rotation);
  if (typeof properties.scale === "number" && Number.isFinite(properties.scale)) {
    object.scale.setScalar(properties.scale);
  } else {
    const scale = asNumberArray(properties.scale, 3);
    if (scale)
      object.scale.fromArray(scale);
  }
}
function colorNumberOr(value, fallback) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
function runtimeNumberOr(value, fallback, minimum) {
  return typeof value === "number" && Number.isFinite(value) && value >= minimum ? value : fallback;
}
function isRuntimeSpawnPointComponent(component) {
  return component.type === "xrift-component" && component.schemaId === "xrift.spawn-point";
}
function isRuntimeOfficialWrapperComponent(schemaId) {
  return schemaId === "xrift.interactable" || schemaId === "xrift.grabbable" || schemaId === "xrift.seat" || schemaId === "xrift.text-input";
}
function isRuntimeOfficialLeafComponent(schemaId) {
  return schemaId === "xrift.video-screen" || schemaId === "xrift.video-player" || schemaId === "xrift.live-video-player" || schemaId === "xrift.video-180-sphere" || schemaId === "xrift.screen-share-display" || schemaId === "xrift.tag-board" || schemaId === "xrift.entry-log-board" || schemaId === "xrift.portal" || schemaId === "xrift.item";
}
function classicShaderDataTextureAssetIds(manifest) {
  const ids = /* @__PURE__ */ new Set();
  for (const asset of Object.values(manifest.assets)) {
    if (asset.kind !== "material" || asset.shader?.kind !== "classic-r3f") {
      continue;
    }
    for (const uniform of Object.values(asset.shader.uniforms)) {
      if (uniform.kind === "texture")
        ids.add(uniform.textureAssetId);
    }
  }
  return ids;
}
function createRuntimeClassicShaderFactory(shader, textures, diagnostics, assetId, assetName) {
  const byVariant = /* @__PURE__ */ new Map();
  return (meshName) => {
    const variant = resolveClassicShaderVariant(shader, meshName);
    const key = variant ? shader.variants.indexOf(variant) : -1;
    const existing = byVariant.get(key);
    if (existing)
      return existing;
    const material = createClassicShaderMaterial(shader, {
      meshName,
      textures,
      onDiagnostic: (diagnostic) => diagnostics.push({
        severity: "warning",
        code: diagnostic.code === "texture-not-loaded" ? "custom-shader-texture-not-loaded" : "custom-shader-texture-unsupported",
        message: diagnostic.message,
        assetId
      })
    });
    material.name = assetName;
    byVariant.set(key, material);
    return material;
  };
}
function runtimeTextureWrapping(value) {
  if (value === "repeat")
    return RepeatWrapping;
  if (value === "mirrored-repeat")
    return MirroredRepeatWrapping;
  return ClampToEdgeWrapping;
}
function createRuntimeMToonMaterial(properties, textures, diagnostics, assetId, doubleSided) {
  const pbr = asRecord(properties.pbrMetallicRoughness);
  const mtoon = asRecord(asRecord(properties.extensions)?.VRMC_materials_mtoon);
  const resolveTexture = (value, colorSpace) => {
    const info = asRecord(value);
    const textureId = info?.textureAssetId;
    if (!info || typeof textureId !== "string")
      return void 0;
    const source = textures.get(textureId);
    if (!source) {
      diagnostics.push({ severity: "warning", code: "texture-not-loaded", message: `Material texture could not be loaded: ${textureId}`, assetId });
      return void 0;
    }
    const texture = configureMaterialTexture(source, info);
    texture.colorSpace = colorSpace === "srgb" ? SRGBColorSpace$1 : NoColorSpace;
    return texture;
  };
  return createMToonMaterial(properties, {
    baseColorMap: resolveTexture(pbr?.baseColorTexture, "srgb"),
    opacityMap: resolveTexture(properties.opacityTexture, "linear"),
    normalMap: resolveTexture(properties.normalTexture, "linear"),
    emissiveMap: resolveTexture(properties.emissiveTexture, "srgb"),
    shadeMultiplyMap: resolveTexture(mtoon?.shadeMultiplyTexture, "srgb"),
    shadingShiftMap: resolveTexture(mtoon?.shadingShiftTexture, "linear"),
    matcapMap: resolveTexture(mtoon?.matcapTexture, "srgb"),
    rimMultiplyMap: resolveTexture(mtoon?.rimMultiplyTexture, "srgb"),
    outlineWidthMultiplyMap: resolveTexture(mtoon?.outlineWidthMultiplyTexture, "linear"),
    uvAnimationMaskMap: resolveTexture(mtoon?.uvAnimationMaskTexture, "linear")
  }, doubleSided);
}
function runtimeDoubleSidedMToonMaterial(component, input) {
  const material = runtimeAuthoredSurfaceMaterial(component, input);
  const binding = component.materialBindings[0];
  const asset = binding ? input.manifest.assets[binding.materialAssetId] : void 0;
  if (asset?.kind !== "material" || !material?.isMToonMaterial || material?.side === DoubleSide)
    return material;
  const doubleSided = createRuntimeMToonMaterial(asset.properties, input.textures, input.diagnostics, asset.id, true);
  doubleSided.name = asset.name;
  return doubleSided;
}
function runtimeAuthoredSurfaceMaterial(component, input) {
  const source = materialForBinding(component, input.materials);
  const binding = component.materialBindings[0];
  const asset = binding ? input.manifest.assets[binding.materialAssetId] : void 0;
  if (asset?.kind !== "material" || typeof asset.properties.color !== "string" || !(source instanceof MeshBasicMaterial || source instanceof MeshStandardMaterial))
    return source;
  const material = source.clone();
  material.color.set(asset.properties.color);
  if (material instanceof MeshStandardMaterial) {
    const emissive = asNumberArray(asset.properties.emissiveFactor, 3);
    if (emissive) {
      const [red = 0, green = 0, blue = 0] = emissive;
      material.emissive.setRGB(red, green, blue, SRGBColorSpace$1);
    }
  }
  material.onBeforeCompile = source.onBeforeCompile;
  material.customProgramCacheKey = source.customProgramCacheKey;
  return material;
}
function configureMaterialTexture(source, textureInfo) {
  const texture = source.clone();
  texture.mapping = UVMapping;
  const texCoord = textureInfo.texCoord;
  if (typeof texCoord === "number" && Number.isInteger(texCoord) && texCoord >= 0) {
    texture.channel = texCoord;
  }
  const transform = asRecord(textureInfo.transform);
  const offset = asNumberArray(transform?.offset, 2);
  const scale = asNumberArray(transform?.scale, 2);
  if (offset)
    texture.offset.set(offset[0] ?? 0, offset[1] ?? 0);
  if (scale)
    texture.repeat.set(scale[0] ?? 1, scale[1] ?? 1);
  if (typeof transform?.rotation === "number") {
    texture.rotation = transform.rotation;
  }
  texture.needsUpdate = true;
  return texture;
}
function disposeXriftLoadResult(result) {
  for (const springBones of result.springBones)
    springBones.dispose();
  const geometries = /* @__PURE__ */ new Set();
  const materials = /* @__PURE__ */ new Set();
  const textures = /* @__PURE__ */ new Set();
  const reflectors = /* @__PURE__ */ new Set();
  const textPanels = /* @__PURE__ */ new Set();
  const collectTexture = (value) => {
    if (value instanceof Texture)
      textures.add(value);
    else if (Array.isArray(value))
      value.forEach(collectTexture);
  };
  result.root.traverse((object) => {
    if (object instanceof Reflector)
      reflectors.add(object);
    if (object instanceof XriftTextPanelObject)
      textPanels.add(object);
    if (!(object instanceof Mesh$1))
      return;
    geometries.add(object.geometry);
    const entries = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of entries) {
      materials.add(material);
      for (const value of Object.values(material)) {
        collectTexture(value);
      }
      if (material.isShaderMaterial) {
        for (const uniform of Object.values(material.uniforms))
          collectTexture(uniform.value);
      }
    }
  });
  for (const texture of result.textures.values())
    textures.add(texture);
  for (const geometry of geometries)
    geometry.dispose();
  for (const material of materials)
    material.dispose();
  for (const texture of textures)
    texture.dispose();
  for (const reflector of reflectors)
    reflector.dispose();
  for (const panel of textPanels)
    panel.dispose();
}
function createPrimitiveGeometry(primitive, cylinder) {
  if (primitive === "box")
    return new BoxGeometry$1();
  if (primitive === "sphere")
    return new SphereGeometry$1(0.5, 32, 20);
  if (primitive === "cylinder") {
    return new CylinderGeometry(...resolveXriftCylinderGeometryArgs(cylinder));
  }
  if (primitive === "cone")
    return new ConeGeometry(0.5, 1, 32);
  return new PlaneGeometry(1, 1);
}
function createTerrainGeometry(terrain) {
  const resolution = Math.max(2, Math.floor(terrain.resolution));
  const positions = new Float32Array(resolution * resolution * 3);
  const indices = [];
  const xStep = terrain.width / (resolution - 1);
  const zStep = terrain.depth / (resolution - 1);
  for (let z = 0; z < resolution; z += 1) {
    for (let x = 0; x < resolution; x += 1) {
      const vertex = z * resolution + x;
      const offset = vertex * 3;
      positions[offset] = x * xStep - terrain.width / 2;
      positions[offset + 1] = terrain.heights[vertex] ?? 0;
      positions[offset + 2] = z * zStep - terrain.depth / 2;
    }
  }
  for (let z = 0; z < resolution - 1; z += 1) {
    for (let x = 0; x < resolution - 1; x += 1) {
      const cell = z * (resolution - 1) + x;
      if (terrain.holes?.[cell])
        continue;
      const topLeft = z * resolution + x;
      const topRight = topLeft + 1;
      const bottomLeft = topLeft + resolution;
      const bottomRight = bottomLeft + 1;
      indices.push(topLeft, bottomLeft, topRight, topRight, bottomLeft, bottomRight);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
function materialForBinding(component, materials) {
  const first = component.materialBindings[0];
  return first ? materials.get(first.materialAssetId) : void 0;
}
function applyModelMaterials(root, loaded, component, manifest, materials, classicShaders, textures) {
  const asset = component.geometry.kind === "model" ? manifest.assets[component.geometry.assetId] : void 0;
  if (!asset || asset.kind !== "model")
    return;
  const bindingBySlot = new Map(component.materialBindings.map((binding) => [
    `${binding.sourceNodeIndex ?? "global"}:${binding.slot}`,
    binding.materialAssetId
  ]));
  root.traverse((object) => {
    if (!(object instanceof Mesh$1))
      return;
    const original = Array.isArray(object.material) ? object.material : [object.material];
    const next = original.map((material, index) => {
      const taggedIndex = material.userData.xriftSourceMaterialIndex;
      const slot = (typeof taggedIndex === "number" ? asset.materialSlots.find((candidate) => candidate.sourceMaterialIndex === taggedIndex) : void 0) ?? asset.materialSlots.find((candidate) => candidate.name === material.name) ?? asset.materialSlots.find((candidate) => candidate.sourceMaterialIndex === index);
      const sourceNodeIndex = nearestSourceNodeIndex(object);
      const materialId = slot ? (sourceNodeIndex === void 0 ? void 0 : bindingBySlot.get(`${sourceNodeIndex}:${slot.slot}`)) ?? bindingBySlot.get(`global:${slot.slot}`) : void 0;
      const materialAsset = materialId ? manifest.assets[materialId] : void 0;
      if (materialAsset?.kind === "material" && materialAsset.shader?.kind === "openbrush") {
        const instance = loaded.sourceMaterials.get(materialAsset.shader.sourceMaterialIndex)?.clone() ?? material;
        const shaderTextures = {};
        for (const [uniformName, binding] of Object.entries(materialAsset.shader.textureBindings ?? {})) {
          const source = textures.get(binding.textureAssetId);
          if (!source)
            continue;
          const texture = source.clone();
          texture.mapping = UVMapping;
          texture.colorSpace = NoColorSpace;
          texture.needsUpdate = true;
          shaderTextures[uniformName] = texture;
        }
        const properties = materialAsset.properties;
        const pbr = asRecord(properties.pbrMetallicRoughness);
        const factor = asNumberArray(pbr?.baseColorFactor, 4) ?? [1, 1, 1, 1];
        applyOpenBrushMaterialProperties(instance, {
          pbrMetallicRoughness: {
            baseColorFactor: [factor[0], factor[1], factor[2], factor[3]],
            roughnessFactor: typeof pbr?.roughnessFactor === "number" ? pbr.roughnessFactor : 1
          },
          alphaMode: properties.alphaMode === "MASK" || properties.alphaMode === "BLEND" ? properties.alphaMode : "OPAQUE",
          alphaCutoff: typeof properties.alphaCutoff === "number" ? properties.alphaCutoff : 0.5
        }, shaderTextures);
        return instance;
      }
      const classicShader = materialId ? classicShaders.get(materialId) : void 0;
      if (classicShader)
        return classicShader(object.name);
      return (materialId ? materials.get(materialId) : void 0) ?? material;
    });
    object.material = Array.isArray(object.material) ? next : next[0] ?? object.material;
    for (const material of next)
      applyClassicShaderMeshState(object, material);
  });
}
function collectSourceMaterials(root) {
  const materials = /* @__PURE__ */ new Map();
  root.traverse((object) => {
    if (!(object instanceof Mesh$1))
      return;
    const entries = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of entries) {
      const sourceIndex = material.userData.xriftSourceMaterialIndex;
      if (typeof sourceIndex === "number" && Number.isInteger(sourceIndex) && sourceIndex >= 0 && !materials.has(sourceIndex)) {
        materials.set(sourceIndex, material);
      }
    }
  });
  return materials;
}
function tagSourceMaterialIndices(gltf) {
  const parser = gltf.parser;
  gltf.scene.traverse((object) => {
    const sourceNodeIndex = parser.associations.get(object)?.nodes;
    if (typeof sourceNodeIndex === "number" && Number.isInteger(sourceNodeIndex)) {
      object.userData.xriftSourceNodeIndex = sourceNodeIndex;
    }
    if (!(object instanceof Mesh$1))
      return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const meshIndex = parser.associations.get(object)?.meshes;
    const primitiveMaterialIndices = typeof meshIndex === "number" && Number.isInteger(meshIndex) ? parser.json?.meshes?.[meshIndex]?.primitives?.map((primitive) => primitive.material).filter((index) => typeof index === "number" && Number.isInteger(index) && index >= 0) ?? [] : [];
    materials.forEach((material, materialOrder) => {
      const sourceIndex = parser.associations.get(material)?.materials ?? primitiveMaterialIndices[materialOrder] ?? (materials.length === 1 ? primitiveMaterialIndices[0] : void 0);
      if (typeof sourceIndex === "number") {
        material.userData.xriftSourceMaterialIndex = sourceIndex;
      }
    });
  });
}
function selectRuntimeSourceNode(root, sourceNodeIndex) {
  if (sourceNodeIndex === void 0)
    return root;
  let selected;
  root.traverse((candidate) => {
    if (selected === void 0 && candidate.userData.xriftSourceNodeIndex === sourceNodeIndex) {
      selected = candidate;
    }
  });
  if (!selected) {
    const missing = new Group$1();
    missing.userData.xriftMissingSourceNodeIndex = sourceNodeIndex;
    return missing;
  }
  for (const child of [...selected.children]) {
    if (typeof child.userData.xriftSourceNodeIndex === "number") {
      selected.remove(child);
    }
  }
  selected.removeFromParent();
  selected.position.set(0, 0, 0);
  selected.quaternion.identity();
  selected.scale.set(1, 1, 1);
  selected.updateMatrix();
  selected.updateMatrixWorld(true);
  return selected;
}
function applyModelPose(root, component) {
  if (!component.modelPose)
    return;
  root.traverse((object) => {
    const sourceNodeIndex = object.userData.xriftSourceNodeIndex;
    const nodeTransform = typeof sourceNodeIndex === "number" ? component.modelPose?.nodes?.[String(sourceNodeIndex)] : void 0;
    if (nodeTransform) {
      object.position.x += nodeTransform.position[0];
      object.position.y += nodeTransform.position[1];
      object.position.z += nodeTransform.position[2];
      object.rotation.x += nodeTransform.rotation[0];
      object.rotation.y += nodeTransform.rotation[1];
      object.rotation.z += nodeTransform.rotation[2];
      object.scale.x *= nodeTransform.scale[0];
      object.scale.y *= nodeTransform.scale[1];
      object.scale.z *= nodeTransform.scale[2];
      if (nodeTransform.visible === false)
        object.visible = false;
    }
    const rotation = component.modelPose?.bones[object.name];
    if (rotation && object.isBone === true && rotation.every((value) => Number.isFinite(value))) {
      object.rotation.x += rotation[0];
      object.rotation.y += rotation[1];
      object.rotation.z += rotation[2];
    }
    if (!(object instanceof Mesh$1) || !object.morphTargetDictionary || !object.morphTargetInfluences) {
      return;
    }
    for (const [name, weight] of Object.entries(component.modelPose?.morphTargets ?? {})) {
      if (typeof weight !== "number" || !Number.isFinite(weight))
        continue;
      const index = object.morphTargetDictionary[name];
      if (index !== void 0) {
        object.morphTargetInfluences[index] = Math.max(0, Math.min(1, weight));
      }
    }
  });
  root.updateMatrixWorld(true);
}
function nearestSourceNodeIndex(object) {
  let current = object;
  while (current) {
    const value = current.userData.xriftSourceNodeIndex;
    if (typeof value === "number" && Number.isInteger(value) && value >= 0) {
      return value;
    }
    current = current.parent;
  }
  return void 0;
}
function runtimeTextPanelConfig(component, fontDirectoryUrl, fontUrl) {
  return {
    ...fontDirectoryUrl === void 0 ? {} : { fontDirectoryUrl },
    ...fontUrl === void 0 ? {} : { fontUrl },
    text: component.text,
    color: component.color,
    fontSize: component.fontSize,
    ...component.maxWidth === void 0 ? {} : { maxWidth: component.maxWidth },
    anchorX: component.anchorX,
    anchorY: component.anchorY,
    outlineWidth: component.outlineWidth,
    outlineColor: component.outlineColor,
    ...component.fontId === void 0 ? {} : { fontId: component.fontId },
    ...component.fontWeight === void 0 ? {} : { fontWeight: component.fontWeight },
    ...component.textAlign === void 0 ? {} : { textAlign: component.textAlign },
    ...component.lineHeight === void 0 ? {} : { lineHeight: component.lineHeight },
    ...component.letterSpacing === void 0 ? {} : { letterSpacing: component.letterSpacing },
    ...component.background === void 0 ? {} : { background: component.background }
  };
}
function runtimeImageQuadConfig(component) {
  return {
    width: component.width,
    ...component.height === void 0 ? {} : { height: component.height },
    anchorX: component.anchorX,
    anchorY: component.anchorY,
    color: component.color,
    opacity: component.opacity,
    alphaMode: component.alphaMode,
    doubleSided: component.doubleSided,
    lit: component.lit
  };
}
function createLight(component, textures) {
  let light;
  if (component.lightType === "ambient") {
    light = new AmbientLight$1(component.color, component.intensity);
  } else if (component.lightType === "hemisphere") {
    light = new HemisphereLight(component.color, component.groundColor ?? "#334155", component.intensity);
  } else if (component.lightType === "point") {
    const point = new PointLight(component.color, component.intensity, component.distance ?? 0, component.decay ?? 2);
    point.castShadow = component.castShadow;
    light = point;
  } else if (component.lightType === "spot") {
    const spot = new SpotLight(component.color, component.intensity, component.distance ?? 0, component.angle ?? Math.PI / 3, component.penumbra ?? 0.5, component.decay ?? 2);
    spot.castShadow = component.castShadow;
    spot.map = component.mapAssetId ? textures.get(component.mapAssetId) ?? null : null;
    light = spot;
  } else if (component.lightType === "rectArea") {
    light = new RectAreaLight(component.color, component.intensity, component.width ?? 1, component.height ?? 1);
  } else {
    const directional = new DirectionalLight(component.color, component.intensity);
    directional.castShadow = component.castShadow;
    light = directional;
  }
  if (light instanceof DirectionalLight || light instanceof PointLight || light instanceof SpotLight) {
    light.shadow.intensity = component.shadowIntensity ?? 1;
    light.shadow.mapSize.set(component.shadowMapWidth ?? component.shadowMapSize ?? 256, component.shadowMapHeight ?? component.shadowMapSize ?? 256);
    light.shadow.radius = component.shadowStyle === "hard" ? 0 : component.shadowRadius ?? 2;
    light.shadow.bias = component.shadowBias ?? -2e-4;
    light.shadow.normalBias = component.shadowNormalBias ?? 0.35;
    light.shadow.blurSamples = component.shadowBlurSamples ?? 8;
    light.shadow.autoUpdate = component.shadowAutoUpdate ?? true;
    light.shadow.needsUpdate = true;
    light.shadow.camera.near = component.shadowCameraNear ?? (light instanceof DirectionalLight ? 1 : 0.5);
    light.shadow.camera.far = component.shadowCameraFar ?? (light instanceof DirectionalLight ? 400 : 500);
    if (light instanceof DirectionalLight) {
      light.shadow.camera.left = component.shadowCameraLeft ?? -120;
      light.shadow.camera.right = component.shadowCameraRight ?? 120;
      light.shadow.camera.top = component.shadowCameraTop ?? 120;
      light.shadow.camera.bottom = component.shadowCameraBottom ?? -120;
    }
    if (light instanceof SpotLight) {
      light.shadow.focus = component.shadowFocus ?? 1;
      light.shadow.aspect = component.shadowAspect ?? 1;
    }
    light.shadow.camera.updateProjectionMatrix();
  }
  if (light instanceof DirectionalLight || light instanceof SpotLight) {
    light.target.position.fromArray(component.targetPosition ?? [0, 0, -1]);
    light.add(light.target);
  }
  light.visible = component.enabled;
  light.userData.xriftStudioComponentId = component.id;
  return light;
}
function asRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
function asNumberArray(value, length) {
  return Array.isArray(value) && value.length === length && value.every((entry) => typeof entry === "number" && Number.isFinite(entry)) ? value : void 0;
}
function browserBaseUrl() {
  if (typeof document !== "undefined")
    return new URL(document.baseURI);
  return new URL("http://localhost/");
}
function resolveUrl(value) {
  return new URL(value, browserBaseUrl());
}

// Also embedded in generated worlds. Keep this module self-contained.
function syncInfiniteSky(mesh, camera, geometryRadius = 1, desiredRadius = 100) {
    const { near, far } = camera;
    let radius = desiredRadius;
    if (Number.isFinite(near) && near > 0 && far > near) {
        const span = far - near;
        const upper = Number.isFinite(far) ? far - span * 0.05 : Infinity;
        // Give oblique rays room at the near plane, even for distant cameras.
        radius = Math.min(upper, Math.max(near * 2, Math.min(desiredRadius, far * 0.5)));
    }
    camera.getWorldPosition(mesh.position);
    mesh.scale.setScalar(radius / geometryRadius);
    mesh.matrixAutoUpdate = false;
    if (mesh.parent) {
        // Keep the full inverse linear transform, including shear from rotated,
        // non-uniform ancestors. Decomposing it into TRS would distort the sky.
        mesh.parent.worldToLocal(mesh.position);
        mesh.matrix.copy(mesh.parent.matrixWorld).invert().scale(mesh.scale);
    }
    else {
        mesh.matrix.makeScale(mesh.scale.x, mesh.scale.y, mesh.scale.z);
    }
    mesh.matrix.setPosition(mesh.position);
    mesh.matrixWorldNeedsUpdate = true;
}

const {Vector3: Vector3$1} = await importShared('three');

/** Default world radius for unit-sphere infinite sky meshes. */
const XRIFT_INFINITE_SKY_RADIUS = 100;
/**
 * Applies the shared Scene Settings sky framing uniforms (`uCenter`,
 * `uRotation`, `uExposure`) to a Sky Shader material when declared.
 */
function applySkyShaderDrivenUniforms(material, skybox) {
    const center = skybox.projection === "infinite" ? [0, 0, 0] : skybox.center;
    const centerUniform = material.uniforms.uCenter;
    if (centerUniform) {
        if (centerUniform.value instanceof Vector3$1) {
            centerUniform.value.set(center[0], center[1], center[2]);
        }
        else {
            centerUniform.value = new Vector3$1(center[0], center[1], center[2]);
        }
    }
    const rotationUniform = material.uniforms.uRotation;
    if (rotationUniform) {
        rotationUniform.value = (skybox.rotationDegrees * Math.PI) / 180;
    }
    const exposureUniform = material.uniforms.uExposure;
    if (exposureUniform) {
        exposureUniform.value = skybox.exposure;
    }
}
/** Runtime manifest guard for a Material Asset usable as a Sky Shader. */
function isRenderableClassicSkyShader(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return false;
    }
    const candidate = value;
    return (candidate.kind === "classic-r3f" &&
        typeof candidate.vertexShader === "string" &&
        typeof candidate.fragmentShader === "string" &&
        typeof candidate.uniforms === "object" &&
        candidate.uniforms !== null &&
        !Array.isArray(candidate.uniforms));
}

/**
 * Publishes the running player so Interactivity Graphs can move it.
 *
 * `useTeleport()` is the one call in the middle, which is what keeps Play and
 * the published world on one path: a graph that teleports in the editor
 * teleports after upload, or it fails in both places for the same reason.
 *
 * Mounted for the length of a run, inside whatever provides the teleport
 * implementation. Nothing here is synchronised: a graph runs inside each
 * viewer's own runtime, so「押したら移動する」moves whoever pressed it.
 */
const {useEffect: useEffect$2,useMemo: useMemo$2} = await importShared('react');

const {useTeleportContext} = await importShared('@xrift/world-components');
function XriftPlayerRuntime({ enabled = true }) {
    // The same object a graph starts its search from, so the two always meet.
    const scene = useXriftRuntimeScope();
    const { teleport } = useTeleportContext();
    const bridge = useMemo$2(() => ({ teleport: (destination) => teleport(destination) }), [teleport]);
    useEffect$2(() => {
        if (!enabled)
            return;
        const holder = scene.userData;
        holder[XRIFT_PLAYER_RUNTIME_USER_DATA_KEY] = bridge;
        return () => {
            delete holder[XRIFT_PLAYER_RUNTIME_USER_DATA_KEY];
        };
    }, [bridge, enabled, scene]);
    return null;
}

/**
 * Publishes XRift's instance state so a graph can share what an action changed.
 *
 * `useInstanceStateContext` is the platform's own synchronisation: the values
 * travel over xrift-frontend's socket, and `states` holds what the instance
 * currently agrees on. This component does nothing but make that reachable from
 * the Three.js scene, the way the Scene and player bridges are - so Studio's
 * Play and a published world go through one path.
 *
 * In Studio there is one viewer and the package's default implementation is a
 * local Map, so a shared action behaves like a local one. That is honest rather
 * than fake: the same send and the same receive run, and the room is simply a
 * room of one.
 *
 * The room's state is one map for the world and everything placed in it. An
 * Item placed twice runs the same graph over the same Entity ids, so each
 * placement keeps its values under its own id: a lamp switched on in one is
 * not switched on in the other. A graph never sees that id. It sends and hears
 * the same names it always has.
 */
const {useEffect: useEffect$1,useLayoutEffect: useLayoutEffect$1,useMemo: useMemo$1,useRef: useRef$1} = await importShared('react');

const {useInstanceStateContext} = await importShared('@xrift/world-components');
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect$1 : useEffect$1;
/** Only the ids this runtime owns, so an unrelated world state is left alone. */
const SHARED_ACTION_PREFIX = "xrift-action:";
function isSharedActionPayload(value) {
    return typeof value === "object" && value !== null && "value" in value;
}
/**
 * The name a graph knows a value by, from the key the room keeps it under.
 *
 * `null` for a key that is not this placement's shared action: the world's own
 * state, another Item's, or another placement of this one.
 */
function sharedActionStateId(placementId, roomKey) {
    const own = xriftPlacedId(placementId, "");
    if (!roomKey.startsWith(own))
        return null;
    const stateId = roomKey.slice(own.length);
    return stateId.startsWith(SHARED_ACTION_PREFIX) ? stateId : null;
}
function XriftInstanceStateRuntime({ enabled = true, }) {
    // The same object a graph starts its search from, so the two always meet.
    const scene = useXriftRuntimeScope();
    const placementId = useXriftPlacementId();
    const { states, sendState } = useInstanceStateContext();
    const statesRef = useRef$1(states);
    const sendStateRef = useRef$1(sendState);
    const placementIdRef = useRef$1(placementId);
    statesRef.current = states;
    sendStateRef.current = sendState;
    placementIdRef.current = placementId;
    const listeners = useRef$1(new Set());
    /** What each id was last seen as, so a re-render is not replayed as a change. */
    const seen = useRef$1(new Map());
    const bridge = useMemo$1(() => ({
        send(stateId, payload) {
            sendStateRef.current(xriftPlacedId(placementIdRef.current, stateId), payload);
        },
        entries() {
            const collected = [];
            const currentPlacementId = placementIdRef.current;
            for (const [roomKey, payload] of statesRef.current) {
                const stateId = sharedActionStateId(currentPlacementId, roomKey);
                if (stateId === null)
                    continue;
                if (!isSharedActionPayload(payload))
                    continue;
                collected.push([stateId, payload]);
            }
            return collected;
        },
        subscribe(listener) {
            listeners.current.add(listener);
            return () => {
                listeners.current.delete(listener);
            };
        },
    }), []);
    useIsomorphicLayoutEffect(() => {
        if (!enabled)
            return;
        registerXriftInstanceStateRuntimeBridge(scene, bridge);
        return () => {
            unregisterXriftInstanceStateRuntimeBridge(scene, bridge);
        };
    }, [bridge, enabled, scene]);
    // The platform hands the map back on every change, so what changed is found
    // by comparing rather than by being told. Serialising is what makes a value
    // that arrived unchanged - a re-render, a reconnect - stop being an event.
    useEffect$1(() => {
        if (!enabled)
            return;
        for (const [roomKey, payload] of states) {
            const stateId = sharedActionStateId(placementId, roomKey);
            if (stateId === null)
                continue;
            if (!isSharedActionPayload(payload))
                continue;
            const encoded = JSON.stringify(payload);
            if (seen.current.get(stateId) === encoded)
                continue;
            seen.current.set(stateId, encoded);
            for (const listener of [...listeners.current])
                listener(stateId, payload);
        }
    }, [enabled, placementId, states]);
    return null;
}

/**
 * The mixer half of live Animation control.
 *
 * Studio's Play preview and a published world each own an `AnimationMixer` and
 * would otherwise each grow their own idea of what "play from 2 seconds" means.
 * One controller, used by both, is what keeps a graph behaving the same way
 * before and after publishing.
 */
const {LoopOnce: LoopOnce$1,LoopRepeat: LoopRepeat$1} = await importShared('three');

function createXriftAnimationMixerController(options) {
    const { mixer, clips, onActiveChange } = options;
    let clipIndex = options.clipIndex;
    let loop = options.loop;
    let speed = options.speed;
    let action = null;
    let active = false;
    const setActive = (next) => {
        if (active === next)
            return;
        active = next;
        onActiveChange?.(next);
    };
    const shape = (target) => {
        target.clampWhenFinished = !loop;
        target.setLoop(loop ? LoopRepeat$1 : LoopOnce$1, loop ? Infinity : 1);
        target.timeScale = speed;
        return target;
    };
    /**
     * The action for the current clip, without changing it.
     *
     * Reading has to be side-effect free: the surface that owns the mixer may have
     * started this clip itself, and shaping it here would quietly overwrite the
     * loop and speed that start chose.
     */
    const peek = () => {
        if (action)
            return action;
        const clip = clips[clipIndex];
        return clip ? mixer.clipAction(clip) : null;
    };
    const ensure = () => {
        if (action)
            return shape(action);
        const clip = clips[clipIndex];
        if (!clip)
            return null;
        action = shape(mixer.clipAction(clip));
        return action;
    };
    /**
     * Clips a graph started, kept apart from the Component's single action.
     *
     * `mixer.clipAction` returns one action per clip, so the two paths cannot
     * share: the Component owning `action` shapes it from its own loop and speed,
     * and a graph shaping the same object would silently change the Component's
     * clip. Keeping the graph's clips in their own map is what lets both run.
     */
    const started = new Map();
    const boundedIndex = (value) => clips.length === 0
        ? -1
        : Math.min(Math.max(Math.trunc(value), 0), clips.length - 1);
    return {
        playClip(nextIndex, options) {
            const index = boundedIndex(nextIndex);
            const clip = clips[index];
            if (!clip)
                return;
            const target = started.get(index) ?? mixer.clipAction(clip);
            started.set(index, target);
            target.clampWhenFinished = !options.loop;
            target.setLoop(options.loop ? LoopRepeat$1 : LoopOnce$1, options.loop ? Infinity : 1);
            target.timeScale = options.speed;
            target.paused = false;
            const from = options.fromSeconds;
            if (from !== null || !target.isRunning()) {
                target.reset();
                target.time =
                    from !== null && Number.isFinite(from)
                        ? Math.min(Math.max(from, 0), clip.duration)
                        : 0;
            }
            target.play();
            setActive(true);
        },
        stopClip(nextIndex) {
            const index = boundedIndex(nextIndex);
            const target = started.get(index);
            if (!target)
                return;
            target.stop();
            started.delete(index);
            if (started.size === 0 && !(action && action.isRunning()))
                setActive(false);
        },
        stopStartedClips() {
            for (const target of started.values())
                target.stop();
            started.clear();
            if (!(action && action.isRunning()))
                setActive(false);
        },
        select(nextIndex, nextLoop) {
            loop = nextLoop;
            const bounded = clips.length === 0
                ? 0
                : Math.min(Math.max(Math.trunc(nextIndex), 0), clips.length - 1);
            if (bounded === clipIndex) {
                if (action)
                    shape(action);
                return;
            }
            // Switching clips keeps whatever the old one was doing: an author who
            // swaps a clip mid-playback means "play that one instead", not "stop".
            const wasPlaying = Boolean(action && action.isRunning() && !action.paused);
            action?.stop();
            action = null;
            clipIndex = bounded;
            const next = ensure();
            if (!next) {
                setActive(false);
                return;
            }
            if (wasPlaying) {
                next.reset();
                next.play();
                setActive(true);
            }
        },
        play(fromSeconds) {
            const target = ensure();
            if (!target)
                return;
            target.paused = false;
            if (fromSeconds !== null || !target.isRunning()) {
                target.reset();
                const clip = clips[clipIndex];
                const start = fromSeconds ?? 0;
                target.time =
                    clip && Number.isFinite(start)
                        ? Math.min(Math.max(start, 0), clip.duration)
                        : 0;
            }
            target.play();
            setActive(true);
        },
        pause() {
            if (action)
                action.paused = true;
            setActive(false);
        },
        stop() {
            action?.stop();
            setActive(false);
        },
        setSpeed(nextSpeed) {
            speed = nextSpeed;
            if (action)
                action.timeScale = nextSpeed;
        },
        seek(seconds) {
            const target = ensure();
            const clip = clips[clipIndex];
            if (!target || !clip)
                return;
            target.time = Math.min(Math.max(seconds, 0), clip.duration);
            // A seek on a stopped clip should show that frame, which needs one mixer
            // step; without it the pose stays wherever the clip last left it.
            if (!target.isRunning()) {
                target.play();
                target.paused = true;
            }
            mixer.update(0);
        },
        sample() {
            const clip = clips[clipIndex];
            const live = peek();
            return {
                playing: Boolean(live && live.isRunning() && !live.paused),
                time: live?.time ?? 0,
                duration: clip?.duration ?? 0,
            };
        },
        dispose() {
            for (const target of started.values())
                target.stop();
            started.clear();
            action?.stop();
            action = null;
            setActive(false);
        },
    };
}

const {Fragment:_Fragment,jsx:_jsx,jsxs:_jsxs} = await importShared('react/jsx-runtime');
const EMPTY_INSTANCING_ENTITIES = [];
const {cloneElement,Fragment,useEffect,useLayoutEffect,useMemo,useRef,useState} = await importShared('react');

const {createPortal,useFrame,useThree} = await importShared('@react-three/fiber');

const {EntryLogBoard:UnplacedEntryLogBoard,Grabbable:UnplacedGrabbable,Item,LiveVideoPlayer:UnplacedLiveVideoPlayer,Mirror,Portal,ScreenShareDisplay:UnplacedScreenShareDisplay,Seat:UnplacedSeat,TagBoard:UnplacedTagBoard,TextInput:UnplacedTextInput,Video180Sphere,VideoPlayer:UnplacedVideoPlayer,VideoScreen:UnplacedVideoScreen,useSpawnPointContext} = await importShared('@xrift/world-components');
const {CuboidCollider,Physics,RigidBody} = await importShared('@react-three/rapier');

const {AmbientLight,BackSide,BoxGeometry,Color,EquirectangularReflectionMapping,AnimationMixer,Euler,Fog,Group,Light,LoopOnce,LoopRepeat,Matrix4,Mesh,PerspectiveCamera,Object3D,Quaternion,SRGBColorSpace,ShaderMaterial,SphereGeometry,Vector3} = await importShared('three');
function XriftWorld(props) {
    return _jsx(XriftRuntimeScene, { ...props, expectedKind: "world" });
}
function XriftItem(props) {
    return _jsx(XriftRuntimeScene, { ...props, expectedKind: "item" });
}
function XriftRuntimeScene({ manifest, assetBaseUrl, fallback = null, onLoad, onError, physics, scripts, expectedKind, }) {
    installPositionalAudioCleanup();
    const renderer = useThree((state) => state.gl);
    // Read here, where nothing has portalled yet: this is the scene the world
    // was mounted in.
    const mountedScene = useThree((state) => state.scene);
    const loader = useMemo(() => new XriftThreeLoader({ assetBaseUrl, renderer, deferMirrorRendering: true }), [assetBaseUrl, renderer]);
    const [result, setResult] = useState(null);
    const onLoadRef = useRef(onLoad);
    onLoadRef.current = onLoad;
    const onErrorRef = useRef(onError);
    onErrorRef.current = onError;
    useEffect(() => {
        let active = true;
        let loaded = null;
        setResult(null);
        void loader
            .load(manifest)
            .then((next) => {
            if (next.manifest.projectKind !== expectedKind) {
                disposeXriftLoadResult(next);
                throw new Error(`Runtime project kind is ${next.manifest.projectKind}; expected ${expectedKind}`);
            }
            if (!active) {
                disposeXriftLoadResult(next);
                return;
            }
            loaded = next;
            setResult(next);
            onLoadRef.current?.(next);
        })
            .catch((reason) => {
            if (!active)
                return;
            onErrorRef.current?.(reason instanceof Error ? reason : new Error(String(reason)));
        });
        return () => {
            active = false;
            if (loaded)
                disposeXriftLoadResult(loaded);
        };
    }, [expectedKind, loader, manifest]);
    const physicsMode = resolveXriftRuntimePhysicsMode(physics, expectedKind);
    const physicsEnabled = physicsMode !== "off";
    const dynamicBodies = useMemo(() => (physicsEnabled && result ? collectRuntimeDynamicBodyEntries(result) : []), [physicsEnabled, result]);
    // A wrapper holds its Entity's content in one group. It is made before any
    // adapter renders, so each one sees the structure the wrappers will mount.
    useMemo(() => {
        if (result)
            prepareRuntimeWrapperVisualRoots(result, scripts);
    }, [result, scripts]);
    const skyAssets = useMemo(() => result && expectedKind === "world" ? runtimeTriggerSkyAssets(result) : undefined, [expectedKind, result]);
    if (!result)
        return fallback;
    // An Item is placed in somebody else's world, next to that world's own
    // content. The Scene settings it was authored under stay behind: fog, the
    // sky and its lighting, the ambient light, the camera, the shadow map, tone
    // mapping with the compositor, and the spawn point all belong to the world.
    // Mounting them rewrote that world for everyone in it and took its render
    // loop, and inside a world whose Item sits under an Entity the scene they
    // reached for was that Entity, which is not a Scene to read settings from.
    const ownsWorldSettings = expectedKind === "world";
    // Triggers and Scripts sit on their Entities through portals, where asking
    // the renderer for the scene returns that Entity. They start from this
    // object instead, which is how a graph reaches another Entity or the fog.
    // An Item starts from its own root, so it finds its own Entities and none
    // of the world it was placed in.
    const scopeRoot = ownsWorldSettings ? mountedScene : result.root;
    const scoped = (_jsxs(XriftRuntimeScope, { root: scopeRoot, children: [_jsx("primitive", { object: result.root }), _jsx(XriftModelInstancing, { root: result.root, entityKey: "xriftStudioEntityId", entityIds: result.manifest.scenes[result.manifest.entryScene]?.modelInstancingEntityIds ?? EMPTY_INSTANCING_ENTITIES }), ownsWorldSettings ? _jsx(XriftShadowMapSettings, { type: runtimeShadowMapType(result.manifest.scenes[result.manifest.entryScene]?.settings) }) : null, _jsx(XriftRuntimeOfficialComponentAdapters, { result: result }), _jsx(XriftRuntimeMeshVisibility, { result: result }), ownsWorldSettings ? _jsx(XriftRuntimePostprocessing, { result: result }) : null, _jsx(XriftRuntimeVegetationWind, { result: result }), _jsx(XriftRuntimeAnimations, { result: result }), _jsx(XriftRuntimeTimeUniforms, { result: result }), ownsWorldSettings ? _jsx(XriftRuntimeSpawnPointAdapter, { result: result }) : null, _jsx(XriftRuntimeParticleAdapters, { result: result }), _jsx(XriftRuntimeAudioAdapters, { result: result }), _jsx(XriftRuntimeLightTextImageBridges, { result: result }), ownsWorldSettings ? _jsx(XriftSceneRuntime, { assets: skyAssets }) : null, _jsx(XriftRuntimeInteractionTriggers, { result: result }), _jsx(XriftRuntimeWrappersAndScripts, { result: result, modules: scripts }), ownsWorldSettings ? _jsx(XriftRuntimeSceneEnvironment, { result: result }) : null] }));
    // An Item set out twice in one world is this component twice, with the same
    // Entity and Component ids in both. Everything underneath asks here which
    // placement it is: the ids handed to the platform, the presses and grabs a
    // graph hears, and the room's state. A world is not placed and gets `null`.
    const content = _jsx(XriftPlacement, { children: scoped });
    if (!physicsEnabled)
        return content;
    const physicsContent = (_jsxs(_Fragment, { children: [content, _jsx(XriftRuntimePhysicsBodies, { result: result, dynamicBodies: dynamicBodies })] }));
    return physicsMode === "inherit" ? physicsContent : (_jsx(Physics, { gravity: runtimeGravity(result), timeStep: "vary", children: physicsContent }));
}
function runtimeShadowMapType(settings) {
    const type = settings && typeof settings === "object" && "shadowMapType" in settings ? settings.shadowMapType : undefined;
    return type === "basic" || type === "pcfSoft" || type === "vsm" ? type : "pcf";
}
const RUNTIME_SKYBOX_VERTEX_SHADER = `
varying vec3 vDirection;
uniform vec3 uCenter;
void main() {
  vec3 worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
  vec3 worldCenter = (modelMatrix * vec4(uCenter, 1.0)).xyz;
  vDirection = worldPosition - worldCenter;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const RUNTIME_SKYBOX_FRAGMENT_SHADER = `
uniform sampler2D uTexture;
uniform bool uHasTexture;
uniform vec3 uTopColor;
uniform vec3 uBottomColor;
uniform float uOffset;
uniform float uExponent;
uniform float uExposure;
uniform float uRotation;
varying vec3 vDirection;
void main() {
  vec3 direction = normalize(vDirection);
  vec3 color;
  if (uHasTexture) {
    vec2 uv = vec2(
      atan(direction.z, direction.x) * 0.15915494309189535 + 0.5,
      asin(clamp(direction.y, -1.0, 1.0)) * 0.3183098861837907 + 0.5
    );
    uv.x = fract(uv.x + uRotation * 0.15915494309189535);
    color = texture2D(uTexture, uv).rgb;
  } else {
    float t = clamp(direction.y * 0.5 + 0.5 + uOffset, 0.0, 1.0);
    t = pow(t, max(uExponent, 0.01));
    color = mix(uBottomColor, uTopColor, t);
  }
  gl_FragColor = vec4(color * uExposure, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
function XriftRuntimeSceneEnvironment({ result }) {
    const { camera, scene } = useThree();
    const settings = useMemo(() => resolveRuntimeSceneEnvironmentSettings(result.manifest.scenes[result.manifest.entryScene]?.settings), [result]);
    const imageAsset = settings.skybox.imageAssetId
        ? result.manifest.assets[settings.skybox.imageAssetId]
        : undefined;
    const imageTexture = settings.skybox.imageAssetId
        ? result.textures.get(settings.skybox.imageAssetId) ?? null
        : null;
    const imageSourceFormat = imageAsset?.kind === "skybox" || imageAsset?.kind === "texture"
        ? imageAsset.sourceFormat
        : undefined;
    const imageAssetFlipY = imageAsset?.kind === "skybox" || imageAsset?.kind === "texture"
        ? imageAsset.flipY
        : false;
    const resolvedFlipY = imageAssetFlipY !== settings.skybox.flipY;
    // Clone before applying skybox colorSpace/flipY/mapping so a texture shared
    // with a mesh keeps its own import settings.
    const skyTexture = useMemo(() => {
        if (!imageTexture)
            return null;
        const cloned = imageTexture.clone();
        if (imageSourceFormat !== "hdr" && imageSourceFormat !== "exr") {
            cloned.colorSpace = SRGBColorSpace;
        }
        cloned.flipY = resolvedFlipY;
        cloned.mapping = EquirectangularReflectionMapping;
        cloned.needsUpdate = true;
        return cloned;
    }, [imageSourceFormat, imageTexture, resolvedFlipY]);
    const skyShaderAsset = settings.skybox.materialAssetId
        ? result.manifest.assets[settings.skybox.materialAssetId]
        : undefined;
    const sceneShader = result.manifest.scenes[result.manifest.entryScene]?.skyShader;
    const skyShader = isRenderableClassicSkyShader(sceneShader)
        ? sceneShader
        : skyShaderAsset?.kind === "material" && isRenderableClassicSkyShader(skyShaderAsset.shader)
            ? skyShaderAsset.shader
            : null;
    const hasOfficialSkybox = useMemo(() => {
        let found = false;
        result.root.traverse((object) => {
            if (found || object.userData.xriftRuntimeSkybox !== true)
                return;
            let current = object;
            let visible = true;
            while (current) {
                if (!current.visible) {
                    visible = false;
                    break;
                }
                current = current.parent;
            }
            if (visible)
                found = true;
        });
        return found;
    }, [result]);
    // Match SceneViewport and compile.ts: a Sky Shader owns the visible sky
    // while the image path still drives IBL when enabled.
    const shaderDrawsSky = !hasOfficialSkybox && settings.skybox.enabled && skyShader !== null;
    const ambient = useMemo(() => {
        if (!settings.ambient.enabled)
            return null;
        const light = new AmbientLight(settings.ambient.color, settings.ambient.intensity);
        light.name = "xrift-scene-ambient";
        return light;
    }, [settings.ambient.color, settings.ambient.enabled, settings.ambient.intensity]);
    const skybox = useMemo(() => {
        if (hasOfficialSkybox)
            return null;
        if (!settings.skybox.enabled)
            return null;
        if (shaderDrawsSky && skyShader) {
            const geometry = createRuntimeSkyGeometry(settings.skybox.projection);
            const material = configureClassicShaderSkyMaterial(createClassicShaderMaterial(skyShader));
            applySkyShaderDrivenUniforms(material, settings.skybox);
            const mesh = new Mesh(geometry, material);
            mesh.name = "xrift-scene-skybox";
            mesh.frustumCulled = false;
            mesh.renderOrder = -1;
            mesh.userData[XRIFT_SCENE_SKYBOX_USER_DATA_KEY] = true;
            if (settings.skybox.projection === "infinite") {
                mesh.scale.setScalar(XRIFT_INFINITE_SKY_RADIUS);
            }
            else {
                mesh.position.fromArray(settings.skybox.meshPosition);
                mesh.rotation.set((settings.skybox.meshRotationDegrees[0] * Math.PI) / 180, (settings.skybox.meshRotationDegrees[1] * Math.PI) / 180, (settings.skybox.meshRotationDegrees[2] * Math.PI) / 180);
                mesh.scale.fromArray(settings.skybox.meshScale);
            }
            return mesh;
        }
        if (settings.skybox.projection === "infinite" && skyTexture)
            return null;
        const geometry = createRuntimeSkyGeometry(settings.skybox.projection);
        const center = settings.skybox.projection === "infinite"
            ? [0, 0, 0]
            : settings.skybox.center;
        const material = new ShaderMaterial({
            side: BackSide,
            depthTest: false,
            depthWrite: false,
            vertexShader: RUNTIME_SKYBOX_VERTEX_SHADER,
            fragmentShader: RUNTIME_SKYBOX_FRAGMENT_SHADER,
            uniforms: {
                uTexture: { value: skyTexture },
                uHasTexture: { value: Boolean(skyTexture) },
                uTopColor: { value: new Color(settings.skybox.topColor) },
                uBottomColor: { value: new Color(settings.skybox.bottomColor) },
                uOffset: { value: settings.skybox.offset },
                uExponent: { value: settings.skybox.exponent },
                uExposure: { value: settings.skybox.exposure },
                uRotation: { value: (settings.skybox.rotationDegrees * Math.PI) / 180 },
                uCenter: { value: new Vector3(center[0], center[1], center[2]) },
            },
        });
        const mesh = new Mesh(geometry, material);
        mesh.name = "xrift-scene-skybox";
        mesh.frustumCulled = false;
        mesh.renderOrder = -1;
        mesh.userData[XRIFT_SCENE_SKYBOX_USER_DATA_KEY] = true;
        if (settings.skybox.projection === "infinite") {
            mesh.scale.setScalar(XRIFT_INFINITE_SKY_RADIUS);
        }
        else {
            mesh.position.fromArray(settings.skybox.meshPosition);
            mesh.rotation.set((settings.skybox.meshRotationDegrees[0] * Math.PI) / 180, (settings.skybox.meshRotationDegrees[1] * Math.PI) / 180, (settings.skybox.meshRotationDegrees[2] * Math.PI) / 180);
            mesh.scale.fromArray(settings.skybox.meshScale);
        }
        return mesh;
    }, [
        hasOfficialSkybox,
        shaderDrawsSky,
        skyShader,
        skyTexture,
        settings.skybox.bottomColor,
        settings.skybox.center,
        settings.skybox.enabled,
        settings.skybox.exponent,
        settings.skybox.exposure,
        settings.skybox.meshPosition,
        settings.skybox.meshRotationDegrees,
        settings.skybox.meshScale,
        settings.skybox.offset,
        settings.skybox.projection,
        settings.skybox.rotationDegrees,
        settings.skybox.topColor,
    ]);
    useEffect(() => {
        const previousFog = scene.fog;
        const previousBackground = scene.background;
        const previousBackgroundIntensity = scene.backgroundIntensity;
        const previousBackgroundRotation = scene.backgroundRotation.clone();
        const previousEnvironment = scene.environment;
        const previousEnvironmentIntensity = scene.environmentIntensity;
        const previousEnvironmentRotation = scene.environmentRotation.clone();
        const typedCamera = camera;
        const previousCamera = {
            near: typedCamera.near,
            far: typedCamera.far,
            fov: typedCamera.fov,
        };
        const rotationRadians = (settings.skybox.rotationDegrees * Math.PI) / 180;
        if (settings.fog.enabled) {
            scene.fog = new Fog(settings.fog.color, settings.fog.near, settings.fog.far);
        }
        else {
            scene.fog = null;
        }
        if (camera instanceof PerspectiveCamera) {
            typedCamera.near = settings.camera.near;
            typedCamera.far = settings.camera.far;
            typedCamera.fov = settings.camera.fov;
            typedCamera.updateProjectionMatrix();
        }
        if (!hasOfficialSkybox &&
            settings.skybox.enabled &&
            !shaderDrawsSky &&
            settings.skybox.projection === "infinite" &&
            skyTexture) {
            scene.background = skyTexture;
            scene.backgroundIntensity = settings.skybox.exposure;
            scene.backgroundRotation.set(0, rotationRadians, 0);
        }
        if (skyTexture && settings.skybox.iblEnabled) {
            scene.environment = skyTexture;
            scene.environmentIntensity = settings.skybox.exposure;
            scene.environmentRotation.set(0, rotationRadians, 0);
        }
        else {
            // Clear any host-provided default environment when Studio authored IBL
            // off or without a sky texture, matching Edit and Play.
            scene.environment = null;
        }
        return () => {
            scene.fog = previousFog;
            scene.background = previousBackground;
            scene.backgroundIntensity = previousBackgroundIntensity;
            scene.backgroundRotation.copy(previousBackgroundRotation);
            scene.environment = previousEnvironment;
            scene.environmentIntensity = previousEnvironmentIntensity;
            scene.environmentRotation.copy(previousEnvironmentRotation);
            if (camera instanceof PerspectiveCamera) {
                typedCamera.near = previousCamera.near;
                typedCamera.far = previousCamera.far;
                typedCamera.fov = previousCamera.fov;
                typedCamera.updateProjectionMatrix();
            }
        };
    }, [camera, hasOfficialSkybox, scene, settings, shaderDrawsSky, skyTexture]);
    useLayoutEffect(() => {
        if (!skybox || settings.skybox.projection !== "infinite")
            return;
        syncInfiniteSky(skybox, camera);
    }, [
        camera,
        settings.skybox.projection,
        skybox,
    ]);
    useFrame(({ clock }) => {
        if (!skybox)
            return;
        if (settings.skybox.projection === "infinite") {
            syncInfiniteSky(skybox, camera);
        }
        if (skybox.material instanceof ShaderMaterial) {
            advanceMaterialTimeUniforms(skybox.material, clock.getElapsedTime());
        }
    });
    // Declared after the scene effect so cleanup restores scene.background and
    // scene.environment before disposing the cloned texture.
    useEffect(() => () => skyTexture?.dispose(), [skyTexture]);
    useEffect(() => () => {
        skybox?.geometry.dispose();
        if (skybox?.material instanceof ShaderMaterial)
            skybox.material.dispose();
    }, [skybox]);
    return (_jsxs(_Fragment, { children: [ambient ? _jsx("primitive", { object: ambient }) : null, skybox ? _jsx("primitive", { object: skybox }) : null] }));
}
function resolveRuntimeSceneEnvironmentSettings(value) {
    const settings = isRecord(value) ? value : {};
    const skybox = isRecord(settings.skybox) ? settings.skybox : {};
    const fog = isRecord(settings.fog) ? settings.fog : {};
    const ambient = isRecord(settings.ambient) ? settings.ambient : {};
    const camera = isRecord(settings.camera) ? settings.camera : {};
    const imageAssetId = typeof skybox.imageAssetId === "string" && skybox.imageAssetId.trim()
        ? skybox.imageAssetId
        : undefined;
    const materialAssetId = typeof skybox.materialAssetId === "string" && skybox.materialAssetId.trim()
        ? skybox.materialAssetId
        : undefined;
    const near = numberOr(camera.near, 0.1, 0.0001);
    const far = Math.max(numberOr(camera.far, 2000, 0.0001), near + 0.0001);
    const fogNear = numberOr(fog.near, 120, 0);
    const fogFar = Math.max(numberOr(fog.far, 600, 0), fogNear + 0.001);
    const resolvedSkyboxEnabled = skybox.enabled === true;
    return {
        skybox: {
            enabled: resolvedSkyboxEnabled,
            iblEnabled: typeof skybox.iblEnabled === "boolean"
                ? skybox.iblEnabled
                : Boolean(imageAssetId && resolvedSkyboxEnabled),
            projection: skybox.projection === "box" || skybox.projection === "dome"
                ? skybox.projection
                : "infinite",
            ...(imageAssetId ? { imageAssetId } : {}),
            ...(materialAssetId ? { materialAssetId } : {}),
            topColor: colorOr(skybox.topColor, "#87ceeb"),
            bottomColor: colorOr(skybox.bottomColor, "#ffffff"),
            offset: numberOr(skybox.offset, 0, -Infinity),
            exponent: numberOr(skybox.exponent, 1, 0.01),
            rotationDegrees: numberOr(skybox.rotationDegrees, 0, -Infinity),
            flipY: skybox.flipY === true,
            exposure: numberOr(skybox.exposure, 1, 0),
            meshPosition: vec3Or(skybox.meshPosition, [0, 0, 0]),
            meshRotationDegrees: vec3Or(skybox.meshRotationDegrees, [0, 0, 0]),
            meshScale: vec3Or(skybox.meshScale, [100, 100, 100], 0.001),
            center: vec3Or(skybox.center, [0, 0.01, 0]),
        },
        fog: {
            enabled: fog.enabled !== false,
            color: colorOr(fog.color, "#18181b"),
            near: Math.min(fogNear, fogFar - 0.001),
            far: fogFar,
        },
        ambient: {
            enabled: ambient.enabled !== false,
            color: colorOr(ambient.color, "#ffffff"),
            intensity: numberOr(ambient.intensity, 0.55, 0),
        },
        camera: { near: Math.min(near, far - 0.0001), far, fov: numberOr(camera.fov, 46, 1) },
    };
}
function createRuntimeSkyGeometry(projection) {
    if (projection === "box") {
        const geometry = new BoxGeometry(1, 1, 1);
        geometry.translate(0, 0.5, 0);
        return geometry;
    }
    if (projection === "dome") {
        const geometry = new SphereGeometry(0.5, 50, 50);
        const position = geometry.attributes.position;
        if (!position)
            return geometry;
        const radius = 0.5;
        const bottomLimit = 0.1;
        const curvatureRadiusSquared = 0.95 * 0.95;
        for (let index = 0; index < position.count; index += 1) {
            const x = position.getX(index) / radius;
            let y = position.getY(index) / radius;
            const z = position.getZ(index) / radius;
            if (y < 0) {
                y *= 0.3;
                if (x * x + z * z < curvatureRadiusSquared)
                    y = -bottomLimit;
            }
            position.setY(index, (y + bottomLimit) * radius);
        }
        position.needsUpdate = true;
        geometry.computeVertexNormals();
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        return geometry;
    }
    return new SphereGeometry(1, 32, 20);
}
/**
 * Which `Grabbable` each Interaction Trigger listens to, read off the manifest.
 *
 * The same resolution Studio's Play and the generated code use, fed with the
 * manifest's own Entities, so a graph that answered a pick-up while authoring
 * answers the same pick-up here.
 */
function resolveRuntimeGrabSources(result) {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    return resolveXriftGrabSources(Object.values(scene?.entities ?? {}).map((entity) => ({
        id: entity.id,
        parentId: entity.parentId,
        grabbable: entity.components.some((component) => component.type === "xrift-component" &&
            component.enabled &&
            component.schemaId === "xrift.grabbable" &&
            // The official prop: a Grabbable switched off cannot be picked up,
            // so it is not what carries the Entities underneath it.
            component.properties.enabled !== false),
        graphs: entity.components.flatMap((component) => component.type === "interaction-trigger" && component.enabled
            ? [component.graph]
            : []),
    })));
}
function isEntityEffectivelyEnabled(entityId, scene) {
    const visited = new Set();
    let currentId = entityId;
    while (currentId) {
        if (visited.has(currentId))
            return false;
        visited.add(currentId);
        const entity = scene.entities[currentId];
        if (!entity || !entity.enabled)
            return false;
        currentId = entity.parentId;
    }
    return true;
}
function isObjectEffectivelyVisible(object) {
    let current = object;
    while (current) {
        if (!current.visible)
            return false;
        current = current.parent;
    }
    return true;
}
function collectRuntimeOfficialComponentTargets(result) {
    const targets = {
        skyboxes: [],
        billboards: [],
        mirrors: [],
        leaves: collectRuntimeOfficialLeafTargets(result),
    };
    result.root.traverse((object) => {
        if (!isObjectEffectivelyVisible(object))
            return;
        if (object.userData.xriftRuntimeSkybox === true)
            targets.skyboxes.push(object);
        if (object.userData.xriftRuntimeBillboardY === true)
            targets.billboards.push(object);
        if (object.userData.xriftMirrorProps)
            targets.mirrors.push(object);
    });
    return targets;
}
function collectRuntimeOfficialLeafTargets(result) {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    if (!scene)
        return [];
    return Object.values(scene.entities).flatMap((entity) => {
        if (!isEntityEffectivelyEnabled(entity.id, scene))
            return [];
        const target = result.entities.get(entity.id);
        if (!target)
            return [];
        const components = entity.components.filter((component) => component.type === "xrift-component" &&
            component.enabled &&
            isRuntimeOfficialLeafSchema(component.schemaId));
        return components.length > 0
            ? [{ key: entity.id, target, components }]
            : [];
    });
}
/**
 * What a wrapper holds: the Entity's own content and its child Entities, moved
 * into one group the wrapper can take in. The loader builds them as Three.js
 * objects under the Entity, where no React element could enclose them.
 */
function prepareRuntimeWrapperVisualRoots(result, modules) {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    if (!scene)
        return;
    for (const entity of Object.values(scene.entities)) {
        const target = result.entities.get(entity.id);
        if (!target)
            continue;
        const wraps = entity.components.some((component) => component.enabled && ((component.type === "xrift-component" &&
            isRuntimeOfficialWrapperSchema(component.schemaId)) ||
            (component.type === "script" &&
                isWrappingScriptModule(modules?.[component.scriptAssetId]))));
        if (wraps)
            runtimeWrapperVisualRoot(target, entity.id);
    }
}
/** A Script whose `renderMode` is `"wrap"`, such as Vehicle or Seat. */
function isWrappingScriptModule(module) {
    return Boolean(module && isCompiledScript(module.default) && module.default.renderMode === "wrap");
}
function runtimeWrapperVisualRoot(target, entityId) {
    const existing = target.userData.xriftRuntimeOfficialVisualRoot;
    if (existing instanceof Object3D)
        return existing;
    const visual = new Group();
    visual.name = `official-wrapper-visual:${entityId}`;
    for (const child of [...target.children])
        visual.add(child);
    target.add(visual);
    target.userData.xriftRuntimeOfficialVisualRoot = visual;
    return visual;
}
function XriftRuntimeOfficialComponentAdapters({ result, }) {
    const camera = useThree((state) => state.camera);
    const targets = useMemo(() => collectRuntimeOfficialComponentTargets(result), [result]);
    const cameraWorldPosition = useMemo(() => new Vector3(), []);
    const targetWorldPosition = useMemo(() => new Vector3(), []);
    const virtualCameraPosition = useMemo(() => new Vector3(), []);
    const cameraForward = useMemo(() => new Vector3(), []);
    const parentPosition = useMemo(() => new Vector3(), []);
    const parentScale = useMemo(() => new Vector3(), []);
    const parentQuaternion = useMemo(() => new Quaternion(), []);
    const parentEuler = useMemo(() => new Euler(), []);
    useFrame(() => {
        for (const skybox of targets.skyboxes) {
            syncInfiniteSky(skybox, camera, 500, 500);
        }
        camera.updateWorldMatrix(true, false);
        cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
        for (const billboard of targets.billboards) {
            billboard.getWorldPosition(targetWorldPosition);
            let referencePosition = cameraWorldPosition;
            const dx = cameraWorldPosition.x - targetWorldPosition.x;
            const dz = cameraWorldPosition.z - targetWorldPosition.z;
            if (dx * dx + dz * dz < 0.01) {
                camera.getWorldDirection(cameraForward);
                cameraForward.y = 0;
                if (cameraForward.lengthSq() < 0.01)
                    continue;
                virtualCameraPosition
                    .copy(cameraWorldPosition)
                    .addScaledVector(cameraForward.normalize(), 1);
                referencePosition = virtualCameraPosition;
            }
            const worldRotationY = Math.atan2(referencePosition.x - targetWorldPosition.x, referencePosition.z - targetWorldPosition.z);
            if (billboard.parent) {
                billboard.parent.updateWorldMatrix(true, false);
                billboard.parent.matrixWorld.decompose(parentPosition, parentQuaternion, parentScale);
                parentEuler.setFromQuaternion(parentQuaternion, "YXZ");
                billboard.rotation.y = worldRotationY - parentEuler.y;
            }
            else {
                billboard.rotation.y = worldRotationY;
            }
        }
    });
    return (_jsxs(_Fragment, { children: [targets.mirrors.map((anchor) => (_jsx(Fragment, { children: createPortal(_jsx(Mirror, { ...anchor.userData.xriftMirrorProps }), anchor) }, anchor.uuid))), targets.leaves.map((target) => (_jsx(Fragment, { children: createPortal(_jsx(XriftRuntimeOfficialLeaves, { components: target.components }), target.target) }, `leaf:${target.key}`)))] }));
}
/*
 * The official Components XRift keys by an id, as one placement renders them.
 *
 * An Item placed twice is the same upload twice, with every authored id in
 * both. XRift keys a grab, a seat, a screen and a board's state by those ids,
 * so each one is given its placement's id in front, and a callback reports as
 * that placement. A world is not placed and is rendered as it was written.
 *
 * The compiler builds the same list for generated code from the Component
 * registry: every string field marked unique within the Scene.
 */
const Interactable = withXriftPlacement(XriftInteractable, "id");
const Grabbable = withXriftPlacement(UnplacedGrabbable, "id");
const Seat = withXriftPlacement(UnplacedSeat, "id");
const TextInput = withXriftPlacement(UnplacedTextInput, "id");
const VideoScreen = withXriftPlacement(UnplacedVideoScreen, "id");
const VideoPlayer = withXriftPlacement(UnplacedVideoPlayer, "id");
const LiveVideoPlayer = withXriftPlacement(UnplacedLiveVideoPlayer, "id");
const ScreenShareDisplay = withXriftPlacement(UnplacedScreenShareDisplay, "id");
const TagBoard = withXriftPlacement(UnplacedTagBoard, "instanceStateKey");
const EntryLogBoard = withXriftPlacement(UnplacedEntryLogBoard, "stateNamespace");
function XriftRuntimeOfficialWrappers({ components, entityId, grabUsage, children, }) {
    const [grabbableTransforms, setGrabbableTransforms] = useState(() => Object.fromEntries(components
        .filter((component) => component.schemaId === "xrift.grabbable")
        .map((component) => [
        stringOr(component.properties.id, component.id),
        parseRuntimeGrabbableTransform(component.properties.transform),
    ])));
    const [textValues, setTextValues] = useState(() => Object.fromEntries(components
        .filter((component) => component.schemaId === "xrift.text-input")
        .map((component) => [
        stringOr(component.properties.id, component.id),
        stringOr(component.properties.value, ""),
    ])));
    const content = components.reduceRight((children, component) => {
        const properties = component.properties;
        if (component.schemaId === "xrift.interactable") {
            const props = {
                id: stringOr(properties.id, component.id),
                type: "button",
                interactionText: typeof properties.interactionText === "string"
                    ? properties.interactionText
                    : undefined,
                enabled: booleanOr(properties.enabled, true),
            };
            return (_jsx(Interactable, { ...props, 
                // The press has to reach the Entity's own graphs. Without this the
                // published world had an Interactable that registered, highlighted
                // under the crosshair, and then did nothing - the same silence
                // Studio's Play had before it grew a host.
                onInteract: () => emitXriftInteraction(entityId), children: children }));
        }
        if (component.schemaId === "xrift.grabbable") {
            const id = stringOr(properties.id, component.id);
            const props = {
                id,
                transform: grabbableTransforms[id] ??
                    parseRuntimeGrabbableTransform(properties.transform),
                sync: booleanOr(properties.sync, true),
                enabled: booleanOr(properties.enabled, true),
            };
            return (_jsx(Grabbable, { ...props, onMove: (next) => setGrabbableTransforms((current) => ({
                    ...current,
                    [id]: {
                        ...(current[id] ??
                            parseRuntimeGrabbableTransform(properties.transform)),
                        ...next,
                    },
                })), ...(grabUsage?.hold
                    ? {
                        onGrab: (event) => emitXriftGrabHold(entityId, "grab", event),
                        onRelease: (event) => emitXriftGrabHold(entityId, "release", event),
                    }
                    : {}), ...(grabUsage?.use
                    ? {
                        onUseStart: () => emitXriftInteraction(entityId, "use-start"),
                        onUseEnd: () => emitXriftInteraction(entityId, "use-end"),
                    }
                    : {}), children: children }));
        }
        if (component.schemaId === "xrift.seat") {
            const props = properties;
            return _jsx(Seat, { ...props, children: children });
        }
        if (component.schemaId === "xrift.text-input") {
            const id = stringOr(properties.id, component.id);
            const props = {
                id,
                placeholder: typeof properties.placeholder === "string"
                    ? properties.placeholder
                    : undefined,
                maxLength: typeof properties.maxLength === "number" &&
                    Number.isFinite(properties.maxLength)
                    ? properties.maxLength
                    : undefined,
                value: textValues[id] ?? stringOr(properties.value, ""),
                interactionText: typeof properties.interactionText === "string"
                    ? properties.interactionText
                    : undefined,
                disabled: booleanOr(properties.disabled, false),
            };
            return (_jsx(TextInput, { ...props, onSubmit: (value) => setTextValues((current) => ({ ...current, [id]: value })), children: children }));
        }
        return children;
    }, children);
    return content;
}
function isRuntimeOfficialWrapperSchema(schemaId) {
    return (schemaId === "xrift.interactable" ||
        schemaId === "xrift.grabbable" ||
        schemaId === "xrift.seat" ||
        schemaId === "xrift.text-input");
}
function isRuntimeOfficialLeafSchema(schemaId) {
    return (schemaId === "xrift.video-screen" ||
        schemaId === "xrift.video-player" ||
        schemaId === "xrift.live-video-player" ||
        schemaId === "xrift.video-180-sphere" ||
        schemaId === "xrift.screen-share-display" ||
        schemaId === "xrift.tag-board" ||
        schemaId === "xrift.entry-log-board" ||
        schemaId === "xrift.portal" ||
        schemaId === "xrift.item");
}
function XriftRuntimeOfficialLeaves({ components, }) {
    return (_jsx(_Fragment, { children: components.map((component) => {
            const properties = component.properties;
            switch (component.schemaId) {
                case "xrift.item":
                    {
                        const itemProps = properties;
                        return (_jsx(XriftPlacedItemBoundary, { itemId: String(itemProps.itemId), children: _jsx(Item, { ...itemProps }) }, `${component.id}:${String(itemProps.itemId)}`));
                    }
                case "xrift.video-screen":
                    return (_jsx(VideoScreen, { ...properties }, component.id));
                case "xrift.video-player":
                    return (_jsx(VideoPlayer, { ...properties }, component.id));
                case "xrift.live-video-player":
                    return (_jsx(LiveVideoPlayer, { ...properties }, component.id));
                case "xrift.video-180-sphere":
                    return (_jsx(Video180Sphere, { ...properties }, component.id));
                case "xrift.screen-share-display":
                    return (_jsx(ScreenShareDisplay, { ...properties }, component.id));
                case "xrift.tag-board":
                    return (_jsx(TagBoard, { ...properties }, component.id));
                case "xrift.entry-log-board":
                    return (_jsx(EntryLogBoard, { ...properties }, component.id));
                case "xrift.portal": {
                    const portalProps = properties;
                    return "worldId" in portalProps &&
                        typeof portalProps.worldId === "string" ? (_jsx(Portal, { ...portalProps, worldId: portalProps.worldId }, component.id)) : (_jsx(Portal, { ...portalProps, instanceId: portalProps.instanceId ?? "" }, component.id));
                }
                default:
                    return null;
            }
        }) }));
}
function parseRuntimeGrabbableTransform(value) {
    const transform = isRecord(value) ? value : {};
    const position = objectVec3(transform.position, { x: 0, y: 0, z: 0 });
    const rotation = objectVec3(transform.rotation, { x: 0, y: 0, z: 0 });
    const scale = typeof transform.scale === "number" && Number.isFinite(transform.scale)
        ? transform.scale
        : 1;
    return { position, rotation, scale };
}
function objectVec3(value, fallback) {
    const object = isRecord(value) ? value : {};
    return {
        x: typeof object.x === "number" && Number.isFinite(object.x) ? object.x : fallback.x,
        y: typeof object.y === "number" && Number.isFinite(object.y) ? object.y : fallback.y,
        z: typeof object.z === "number" && Number.isFinite(object.z) ? object.z : fallback.z,
    };
}
function colorOr(value, fallback) {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
        ? value
        : fallback;
}
function stringOr(value, fallback) {
    return typeof value === "string" ? value : fallback;
}
function booleanOr(value, fallback) {
    return typeof value === "boolean" ? value : fallback;
}
/**
 * Runs the Scene's Interaction Trigger graphs.
 *
 * `runtime.json` used to be data with no behaviour: the compiler refused to
 * stage a Scene with a trigger, because the manifest could carry the graph but
 * nothing on this side read it, and publishing a world whose buttons silently
 * did nothing was worse than refusing. This is the other half - the graph runs
 * here exactly as it runs in Studio's Play, through the same component.
 *
 * The world owns one Scene bridge, even when no enabled trigger exists.
 * Player and room state are mounted with the triggers.
 *
 * Each trigger is mounted on its Entity through a portal, so the object it
 * searches from comes from `XriftRuntimeScope` and not from the renderer.
 *
 * An Item carries no Scene bridge. Fog, the sky, exposure and the camera are
 * the world's, so a Scene action in an Item's graph finds nothing to write to
 * once the Item is placed, and the world it sits in keeps its own look. The
 * player and the room's shared state are not the world's settings, and an
 * Item's graph still reaches them.
 *
 * The Scene bridge is handed the sky images the graphs name, as the generated
 * world hands them over. Without them「Skyboxの画像を切り替える」asked for an
 * image the bridge had never heard of, and the sky stayed as it was.
 */
function XriftRuntimeInteractionTriggers({ result, }) {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    const triggers = useMemo(() => {
        if (!scene)
            return [];
        const grabSources = resolveRuntimeGrabSources(result);
        return Object.values(scene.entities).flatMap((entity) => {
            if (!isEntityEffectivelyEnabled(entity.id, scene))
                return [];
            const target = result.entities.get(entity.id);
            if (!target)
                return [];
            const grabEntityId = grabSources.sourceByEntity.get(entity.id);
            return entity.components.flatMap((component, order) => {
                if (component.type !== "interaction-trigger" || !component.enabled) {
                    return [];
                }
                return [
                    _jsx(Fragment, { children: createPortal(_jsx(XriftInteractionTriggerRuntime, { entityId: entity.id, ...(grabEntityId ? { grabEntityId } : {}), graph: component.graph, componentId: component.id, order: order }, `${entity.id}:${component.id}`), target) }, `${entity.id}:${component.id}`),
                ];
            });
        });
    }, [result, scene]);
    if (triggers.length === 0)
        return null;
    return (_jsxs(_Fragment, { children: [_jsx(XriftPlayerRuntime, {}), _jsx(XriftInstanceStateRuntime, {}), triggers] }));
}
/**
 * Runs the Scene's Script Components through the host Studio's Play uses, and
 * mounts the official Components that wrap an Entity's content.
 *
 * The modules come from the world's entry, which imports each one statically;
 * the manifest contributes only which Entity runs which script, in what order
 * and with which values. Order follows the same walk as Play and the generated
 * world: Entity hierarchy first, then Component order inside an Entity.
 *
 * A wrapper, an official one such as Seat or a Script whose `renderMode` is
 * `"wrap"` such as Vehicle, holds the Entity's content and every child Entity.
 * Each is mounted inside its nearest wrapping ancestor, as Play and the
 * generated world nest them in JSX, so a Seat inside a Vehicle finds that
 * Vehicle through React context. Official wrappers enclose the Entity's
 * wrapping Scripts, as they do in Play.
 */
function XriftRuntimeWrappersAndScripts({ result, modules, }) {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    const plan = useMemo(() => {
        const mounted = [];
        let scriptCount = 0;
        if (!scene)
            return { mounted, scriptCount };
        const urls = runtimeScriptAssetUrls(result);
        const grabSources = resolveRuntimeGrabSources(result);
        const resolveEntity = (entityId) => result.entities.get(entityId) ?? null;
        const visited = new Set();
        const visit = (entityId, scope, active) => {
            const entity = scene.entities[entityId];
            if (!entity || visited.has(entityId))
                return;
            visited.add(entityId);
            const target = result.entities.get(entity.id);
            // A disabled Entity runs no Script, with its subtree, as the generated
            // world leaves it out of its JSX. Official wrappers keep mounting on the
            // hidden Entity the loader still builds, as they did before Scripts
            // could wrap.
            const enabled = active && entity.enabled;
            const official = target
                ? entity.components.filter((component) => component.type === "xrift-component" &&
                    component.enabled &&
                    isRuntimeOfficialWrapperSchema(component.schemaId))
                : [];
            const wrapping = [];
            const appended = [];
            if (enabled && target && modules) {
                for (const component of entity.components) {
                    if (component.type !== "script" || !component.enabled)
                        continue;
                    const module = modules[component.scriptAssetId];
                    if (!module || !isCompiledScript(module.default))
                        continue;
                    const render = typeof module.Render === "function"
                        ? module.Render
                        : undefined;
                    // Only the Assets this Component declares, as Play and the generated
                    // world hand them out.
                    const descriptors = new Map();
                    for (const assetId of component.assetReferences) {
                        const url = urls.get(assetId);
                        if (!url)
                            continue;
                        const textureDefaults = component.assetTextureDefaults?.[assetId];
                        descriptors.set(assetId, textureDefaults ? { url, textureDefaults } : { url });
                    }
                    const host = (_jsx(XriftScriptHost, { script: module.default, ...(render ? { render } : {}), properties: component.properties, entityId: entity.id, entityName: entity.name, componentId: component.id, order: scriptCount, assetReferences: [...component.assetReferences].sort(), entityReferences: [...component.entityReferences].sort(), resolveAsset: (assetId) => descriptors.get(assetId) ?? null, resolveAssetUrl: (assetId) => descriptors.get(assetId)?.url ?? null, resolveEntity: resolveEntity }, `${entity.id}:${component.id}`));
                    scriptCount += 1;
                    (module.default.renderMode === "wrap" ? wrapping : appended).push(host);
                }
            }
            let inner = scope;
            if (target && (official.length > 0 || wrapping.length > 0)) {
                const visual = runtimeWrapperVisualRoot(target, entity.id);
                const held = [];
                inner = held;
                scope.push(_jsx(Fragment, { children: createPortal(_jsxs(XriftRuntimeEntityWrapper, { entityId: entity.id, official: official, grabUsage: grabSources.usageBySource.get(entity.id), scripts: wrapping, children: [_jsx("primitive", { object: visual }), held] }), target) }, `wrap:${entity.id}`));
            }
            if (target) {
                for (const host of appended) {
                    inner.push(_jsx(Fragment, { children: createPortal(host, target) }, host.key));
                }
            }
            for (const childId of entity.children)
                visit(childId, inner, enabled);
        };
        for (const rootId of scene.rootEntityIds)
            visit(rootId, mounted, true);
        return { mounted, scriptCount };
    }, [modules, result, scene]);
    // The generated world marks its root the same way, so a script that looks
    // for its own world instance finds this one and never a neighbour's.
    useLayoutEffect(() => {
        if (plan.scriptCount === 0)
            return;
        const previous = result.root.userData.xriftScriptScope;
        result.root.userData.xriftScriptScope = true;
        return () => {
            result.root.userData.xriftScriptScope = previous;
        };
    }, [plan.scriptCount, result]);
    if (plan.mounted.length === 0)
        return null;
    if (plan.scriptCount === 0)
        return _jsx(_Fragment, { children: plan.mounted });
    return (_jsx(XriftScriptRoot, { assetBaseUrl: result.assetBaseUrl.toString(), children: plan.mounted }));
}
/**
 * One Entity's wrappers around what it holds: its official wrappers outside,
 * then its wrapping Scripts in Component order, the first outermost.
 */
function XriftRuntimeEntityWrapper({ entityId, official, grabUsage, scripts, children, }) {
    const wrapped = scripts.reduceRight((content, host) => cloneElement(host, undefined, content), children);
    return official.length > 0 ? (_jsx(XriftRuntimeOfficialWrappers, { components: official, entityId: entityId, grabUsage: grabUsage, children: wrapped })) : wrapped;
}
/**
 * The sky images this Scene's graphs can switch to, ready for the Scene bridge.
 *
 * Only what an enabled trigger names in `assetReferences`, which is what the
 * compiler derives from the graph and what the generated world hands over.
 * `flipY` is the Asset's own import setting, as the manifest carries it: the
 * Scene's flip belongs to the authored sky and not to a swapped-in one.
 */
function runtimeTriggerSkyAssets(result) {
    const assets = {};
    const scene = result.manifest.scenes[result.manifest.entryScene];
    if (!scene)
        return assets;
    for (const entity of Object.values(scene.entities)) {
        if (!isEntityEffectivelyEnabled(entity.id, scene))
            continue;
        for (const component of entity.components) {
            if (component.type !== "interaction-trigger" || !component.enabled)
                continue;
            for (const assetId of component.assetReferences ?? []) {
                const asset = result.manifest.assets[assetId];
                if (!asset || (asset.kind !== "texture" && asset.kind !== "skybox"))
                    continue;
                assets[assetId] = {
                    url: new URL(asset.url, result.assetBaseUrl).toString(),
                    ...(asset.sourceFormat ? { sourceFormat: asset.sourceFormat } : {}),
                    flipY: asset.flipY,
                    name: asset.name,
                };
            }
        }
    }
    return assets;
}
/** Each published Asset's absolute URL, resolved like every other Asset. */
function runtimeScriptAssetUrls(result) {
    const urls = new Map();
    for (const asset of Object.values(result.manifest.assets)) {
        if (!("url" in asset) || typeof asset.url !== "string")
            continue;
        urls.set(asset.id, new URL(asset.url, result.assetBaseUrl).toString());
    }
    return urls;
}
function resolveRuntimeParticleAppearance(result, properties) {
    const renderer = isRecord(properties.renderer) ? properties.renderer : {};
    const textureAssetId = typeof renderer.textureAssetId === "string" && renderer.textureAssetId.trim()
        ? renderer.textureAssetId
        : undefined;
    const map = textureAssetId ? result.textures.get(textureAssetId) ?? null : null;
    const materialAssetId = typeof renderer.materialAssetId === "string" && renderer.materialAssetId.trim()
        ? renderer.materialAssetId
        : undefined;
    const materialAsset = materialAssetId
        ? result.manifest.assets[materialAssetId]
        : undefined;
    if (materialAsset?.kind === "material") {
        const props = materialAsset.properties;
        const pbr = isRecord(props.pbrMetallicRoughness)
            ? props.pbrMetallicRoughness
            : undefined;
        const factor = pbr?.baseColorFactor;
        if (Array.isArray(factor) &&
            factor.length >= 3 &&
            factor.slice(0, 3).every((v) => typeof v === "number" && Number.isFinite(v))) {
            const color = new Color().setRGB(factor[0], factor[1], factor[2], SRGBColorSpace);
            const opacity = typeof factor[3] === "number" && Number.isFinite(factor[3])
                ? factor[3]
                : typeof props.opacity === "number" && Number.isFinite(props.opacity)
                    ? props.opacity
                    : 1;
            return { color, opacity, map };
        }
        const color = typeof props.color === "string" ? props.color : "#ffffff";
        const opacity = typeof props.opacity === "number" && Number.isFinite(props.opacity)
            ? props.opacity
            : 1;
        return { color, opacity, map };
    }
    return { color: "#ffffff", opacity: 1, map };
}
function XriftRuntimeParticleAdapters({ result }) {
    const portals = useMemo(() => {
        const scene = result.manifest.scenes[result.manifest.entryScene];
        if (!scene)
            return [];
        return Object.values(scene.entities).flatMap((entity) => {
            if (!isEntityEffectivelyEnabled(entity.id, scene))
                return [];
            const target = result.entities.get(entity.id);
            if (!target)
                return [];
            return entity.components.flatMap((component) => {
                if (component.type !== "particle-emitter" || !component.enabled) {
                    return [];
                }
                const asset = result.manifest.assets[component.particleAssetId];
                if (!asset || asset.kind !== "particle")
                    return [];
                const config = parseRuntimeParticleConfig(asset.properties);
                if (!config)
                    return [];
                const appearance = resolveRuntimeParticleAppearance(result, asset.properties);
                return [
                    _jsx(Fragment, { children: createPortal(_jsx(XriftScriptParticleEmitter, { componentId: component.id, config: config, color: appearance.color, opacity: appearance.opacity, map: appearance.map }, `${entity.id}:${component.id}`), target) }, `${entity.id}:${component.id}`),
                ];
            });
        });
    }, [result]);
    return _jsx(_Fragment, { children: portals });
}
/**
 * Attaches runtime override bridges onto Light, Text, and Image objects loaded
 * by `XriftThreeLoader`, so Node Graphs and Scripts can read and update them in
 * browser-published worlds and items the same way they do in Play and Classic.
 */
function XriftRuntimeLightTextImageBridges({ result }) {
    const invalidate = useThree((state) => state.invalidate);
    const entries = useMemo(() => {
        const scene = result.manifest.scenes[result.manifest.entryScene];
        const lightComponents = new Map();
        if (scene) {
            for (const entity of Object.values(scene.entities)) {
                for (const component of entity.components) {
                    if (component.type === "light") {
                        lightComponents.set(component.id, component);
                    }
                }
            }
        }
        const lights = [];
        const texts = [];
        const images = [];
        result.root.traverse((object) => {
            const componentId = object.userData.xriftStudioComponentId;
            if (typeof componentId !== "string" || !componentId)
                return;
            if (object instanceof Light) {
                const component = lightComponents.get(componentId);
                if (!component)
                    return;
                // This loader does not bind baked lightmaps. Keep direct lighting
                // until a map containing this specific light is actually applied.
                const bridge = createXriftLightRuntimeBridge({
                    componentId,
                    lightType: component.lightType,
                    enabled: component.enabled,
                    color: component.color,
                    intensity: component.intensity,
                    ...(component.lightType === "point" || component.lightType === "spot"
                        ? { distance: component.distance ?? 0 }
                        : {}),
                });
                lights.push({ light: object, bridge, appliedRevision: bridge.read().revision });
                return;
            }
            if (object instanceof XriftTextPanelObject) {
                const baseConfig = object.userData.xriftRuntimeTextConfig;
                if (!baseConfig)
                    return;
                const backgroundTexture = object.userData.xriftRuntimeTextBackgroundTexture ??
                    null;
                const bridge = createXriftTextRuntimeBridge(componentId);
                texts.push({
                    panel: object,
                    bridge,
                    baseConfig,
                    backgroundTexture,
                    appliedRevision: bridge.read().revision,
                });
                return;
            }
            if (object instanceof XriftImageQuadObject) {
                const baseConfig = object.userData.xriftRuntimeImageConfig;
                if (!baseConfig)
                    return;
                const texture = object.userData.xriftRuntimeImageTexture ??
                    null;
                const bridge = createXriftImageRuntimeBridge(componentId);
                images.push({
                    quad: object,
                    bridge,
                    baseConfig,
                    texture,
                    appliedRevision: bridge.read().revision,
                });
            }
        });
        return { lights, texts, images };
    }, [result]);
    useLayoutEffect(() => {
        for (const entry of entries.lights) {
            entry.light.userData[XRIFT_LIGHT_RUNTIME_USER_DATA_KEY] = entry.bridge;
        }
        for (const entry of entries.texts) {
            entry.panel.userData[XRIFT_TEXT_RUNTIME_USER_DATA_KEY] = entry.bridge;
        }
        for (const entry of entries.images) {
            entry.quad.userData[XRIFT_IMAGE_RUNTIME_USER_DATA_KEY] = entry.bridge;
        }
        return () => {
            for (const entry of entries.lights) {
                const holder = entry.light.userData;
                if (holder[XRIFT_LIGHT_RUNTIME_USER_DATA_KEY] === entry.bridge) {
                    delete holder[XRIFT_LIGHT_RUNTIME_USER_DATA_KEY];
                }
            }
            for (const entry of entries.texts) {
                const holder = entry.panel.userData;
                if (holder[XRIFT_TEXT_RUNTIME_USER_DATA_KEY] === entry.bridge) {
                    delete holder[XRIFT_TEXT_RUNTIME_USER_DATA_KEY];
                }
            }
            for (const entry of entries.images) {
                const holder = entry.quad.userData;
                if (holder[XRIFT_IMAGE_RUNTIME_USER_DATA_KEY] === entry.bridge) {
                    delete holder[XRIFT_IMAGE_RUNTIME_USER_DATA_KEY];
                }
            }
        };
    }, [entries]);
    useFrame(() => {
        let changed = false;
        for (const entry of entries.lights) {
            const state = entry.bridge.read();
            if (entry.appliedRevision === state.revision)
                continue;
            entry.appliedRevision = state.revision;
            applyLightRuntimeState(entry.light, state, false);
            changed = true;
        }
        for (const entry of entries.texts) {
            const state = entry.bridge.read();
            if (entry.appliedRevision === state.revision)
                continue;
            entry.appliedRevision = state.revision;
            entry.panel.update(applyXriftTextRuntimeOverrides(entry.baseConfig, state.overrides), entry.backgroundTexture);
            entry.panel.visible = state.enabled ?? true;
            changed = true;
        }
        for (const entry of entries.images) {
            const state = entry.bridge.read();
            if (entry.appliedRevision === state.revision)
                continue;
            entry.appliedRevision = state.revision;
            entry.quad.update(applyXriftImageRuntimeOverrides(entry.baseConfig, state.overrides), entry.texture, false);
            entry.quad.visible = state.enabled ?? true;
            changed = true;
        }
        if (changed)
            invalidate();
    });
    return null;
}
function XriftRuntimeAudioAdapters({ result }) {
    const portals = useMemo(() => {
        const scene = result.manifest.scenes[result.manifest.entryScene];
        if (!scene)
            return [];
        return Object.values(scene.entities).flatMap((entity) => {
            if (!isEntityEffectivelyEnabled(entity.id, scene))
                return [];
            const target = result.entities.get(entity.id);
            if (!target)
                return [];
            return entity.components.flatMap((component) => {
                if (component.type !== "audio-source")
                    return [];
                const asset = component.audioAssetId
                    ? result.manifest.assets[component.audioAssetId]
                    : undefined;
                if (!asset || asset.kind !== "audio")
                    return [];
                return [
                    _jsx(Fragment, { children: createPortal(_jsx(XriftAudioSource, { componentId: component.id, audioAssetId: asset.id, assetUrl: new URL(asset.url, result.assetBaseUrl).toString(), sourceStatus: "available", enabled: component.enabled, volume: numberOr(component.volume, 1, 0), loop: component.loop, autoplay: component.autoplay, spatial: component.spatial, refDistance: numberOr(component.refDistance, 1, 0), rolloffFactor: numberOr(component.rolloffFactor, 1, 0), maxDistance: numberOr(component.maxDistance, 10000, 0) }, `${entity.id}:${component.id}`), target) }, `${entity.id}:${component.id}`),
                ];
            });
        });
    }, [result]);
    return _jsx(_Fragment, { children: portals });
}
function parseRuntimeParticleConfig(value) {
    const range = (candidate, fallback, minValue = -Infinity, sort = false) => {
        if (!isRecord(candidate))
            return { min: fallback[0], max: fallback[1] };
        const first = numberOr(candidate.min, fallback[0], minValue);
        const second = numberOr(candidate.max, fallback[1], minValue);
        return sort && first > second
            ? { min: second, max: first }
            : { min: first, max: second };
    };
    const vec3 = (candidate, fallback) => vec3Or(candidate, fallback);
    const color4 = (candidate, fallback) => Array.isArray(candidate) &&
        candidate.length === 4 &&
        candidate.every((entry) => typeof entry === "number" && Number.isFinite(entry))
        ? [
            candidate[0],
            candidate[1],
            candidate[2],
            candidate[3],
        ]
        : fallback;
    const emission = isRecord(value.emission) ? value.emission : {};
    const shape = isRecord(value.shape) ? value.shape : { type: "point" };
    const renderer = isRecord(value.renderer) ? value.renderer : {};
    const shapeType = shape.type;
    const resolvedShape = shapeType === "sphere"
        ? { type: "sphere", radius: numberOr(shape.radius, 0.5, 0) }
        : shapeType === "cone"
            ? {
                type: "cone",
                radius: numberOr(shape.radius, 0.18, 0),
                angle: numberOr(shape.angle, 24, 0),
            }
            : shapeType === "box"
                ? { type: "box", size: vec3(shape.size, [1, 1, 1]) }
                : { type: "point" };
    const bursts = Array.isArray(emission.bursts)
        ? emission.bursts.flatMap((burst) => {
            if (!isRecord(burst))
                return [];
            return [
                {
                    time: numberOr(burst.time, 0, 0),
                    count: numberOr(burst.count, 0, 0),
                    cycles: numberOr(burst.cycles, 1, 0),
                    interval: numberOr(burst.interval, 0, 0),
                },
            ];
        })
        : [];
    return {
        maxParticles: Math.max(1, Math.min(10000, Math.floor(numberOr(value.maxParticles, 1000, 0)))),
        duration: Math.max(0.01, numberOr(value.duration, 5, 0)),
        looping: value.looping !== false,
        prewarm: value.prewarm === true,
        simulationSpace: value.simulationSpace === "world" ? "world" : "local",
        startDelay: range(value.startDelay, [0, 0], 0, true),
        startLifetime: range(value.startLifetime, [1, 2], 0, true),
        startSpeed: range(value.startSpeed, [0.8, 1.6]),
        startSize: range(value.startSize, [0.08, 0.16], 0, true),
        startRotation: range(value.startRotation, [0, Math.PI * 2], -Infinity, true),
        gravity: vec3(value.gravity, [0, -0.35, 0]),
        emission: {
            rateOverTime: Math.max(0, numberOr(emission.rateOverTime, 28, 0)),
            bursts,
        },
        shape: resolvedShape,
        colorOverLifetime: {
            start: color4(isRecord(value.colorOverLifetime)
                ? value.colorOverLifetime.start
                : undefined, [1, 0.82, 0.35, 1]),
            end: color4(isRecord(value.colorOverLifetime)
                ? value.colorOverLifetime.end
                : undefined, [1, 0.18, 0.04, 0]),
        },
        sizeOverLifetime: range(value.sizeOverLifetime, [1, 0.15], 0),
        velocityOverLifetime: {
            linear: vec3(isRecord(value.velocityOverLifetime)
                ? value.velocityOverLifetime.linear
                : undefined, [0, 0, 0]),
            orbital: vec3(isRecord(value.velocityOverLifetime)
                ? value.velocityOverLifetime.orbital
                : undefined, [0, 0, 0]),
        },
        renderer: {
            mode: renderer.mode === "stretched-billboard"
                ? "stretched-billboard"
                : "billboard",
            blending: renderer.blending === "normal" ? "normal" : "additive",
            sortMode: renderer.sortMode === "none" ||
                renderer.sortMode === "youngest" ||
                renderer.sortMode === "oldest"
                ? renderer.sortMode
                : "distance",
            castShadow: renderer.castShadow === true,
            receiveShadow: renderer.receiveShadow === true,
        },
    };
}
function XriftRuntimeSpawnPointAdapter({ result }) {
    const { setSpawnPoint } = useSpawnPointContext();
    const published = useRef(false);
    const spawnPointRef = useRef(null);
    useLayoutEffect(() => {
        published.current = false;
        const marker = result.spawnPoints.values().next().value;
        if (!marker) {
            spawnPointRef.current = null;
            return;
        }
        // Resolve after `<primitive object={result.root} />` has mounted so any
        // enclosing `<group position scale>` transform is included.
        result.root.parent?.updateWorldMatrix(true, false);
        result.root.updateMatrixWorld(true);
        const position = new Vector3();
        const quaternion = new Quaternion();
        marker.getWorldPosition(position);
        marker.getWorldQuaternion(quaternion);
        const yaw = new Euler().setFromQuaternion(quaternion, "YXZ").y;
        spawnPointRef.current = {
            position: [position.x, position.y, position.z],
            yaw: ((yaw * 180) / Math.PI + 360) % 360,
        };
    }, [result]);
    useFrame(() => {
        if (!spawnPointRef.current || published.current)
            return;
        setSpawnPoint(spawnPointRef.current);
        published.current = true;
    });
    return null;
}
function XriftRuntimePhysicsBodies({ result, dynamicBodies, }) {
    const entries = useMemo(() => collectRuntimeColliderEntries(result), [result]);
    useEffect(() => () => {
        for (const entry of dynamicBodies) {
            disposeRuntimePhysicsClone(entry.mesh);
            entry.visual.removeFromParent();
        }
    }, [dynamicBodies]);
    return (_jsxs(_Fragment, { children: [entries.map((entry) => (_jsxs(RigidBody, { type: "fixed", colliders: false, userData: { xriftRigidBodyBoundary: true }, position: entry.position, rotation: entry.rotation, sensor: entry.mesh ? entry.meshSensor : false, friction: entry.mesh ? entry.meshFriction : undefined, restitution: entry.mesh ? entry.meshRestitution : undefined, children: [entry.mesh ? (_jsx("group", { scale: entry.scale, children: _jsx(XRiftStudioMeshColliders, { type: entry.meshType, sensor: entry.meshSensor, friction: entry.meshFriction, restitution: entry.meshRestitution, children: _jsx("primitive", { object: entry.mesh }) }) })) : null, entry.boxes.map((box, index) => (_jsx(CuboidCollider, { args: box.halfExtents, position: box.center, rotation: box.rotation, sensor: box.sensor, friction: box.friction, restitution: box.restitution }, `${entry.id}:box:${index}`)))] }, entry.id))), dynamicBodies.map((entry) => (_jsx(XriftRuntimeDynamicBody, { entry: entry }, `dynamic:${entry.id}`)))] }));
}
function XriftRuntimeDynamicBody({ entry, }) {
    // Keep the source visible until the replacement body has actually committed.
    // Hiding it while collecting render data is a render-time side effect: if
    // Rapier/React throws before this component mounts, XRift is left with a
    // successfully loaded GLB whose source object is permanently invisible.
    useLayoutEffect(() => {
        const sourceVisible = entry.source.visible;
        const visualVisible = entry.visual.visible;
        entry.visual.visible = sourceVisible;
        entry.source.visible = false;
        return () => {
            entry.source.visible = sourceVisible;
            entry.visual.visible = visualVisible;
        };
    }, [entry]);
    const hasExplicitCollider = entry.mesh !== null || entry.boxes.length > 0;
    const autoCollider = hasExplicitCollider || entry.autoColliders === "none"
        ? false
        : entry.autoColliders === "trimesh"
            ? "hull"
            : entry.autoColliders;
    return (_jsxs(RigidBody, { type: entry.bodyType, colliders: false, userData: { xriftRigidBodyBoundary: true }, position: entry.position, rotation: entry.rotation, sensor: entry.sensor, friction: entry.friction, restitution: entry.restitution, gravityScale: entry.gravityScale, linearDamping: entry.linearDamping, angularDamping: entry.angularDamping, canSleep: entry.canSleep, ccd: entry.ccd, lockTranslations: entry.lockTranslations, lockRotations: entry.lockRotations, children: [autoCollider ? _jsx(XRiftStudioMeshColliders, { type: autoCollider, children: _jsx("primitive", { object: entry.visual }) }) : _jsx("primitive", { object: entry.visual }), entry.mesh ? (_jsx("group", { scale: entry.scale, children: _jsx(XRiftStudioMeshColliders, { type: entry.meshType, sensor: entry.meshSensor, friction: entry.meshFriction, restitution: entry.meshRestitution, children: _jsx("primitive", { object: entry.mesh }) }) })) : null, entry.boxes.map((box, index) => (_jsx(CuboidCollider, { args: box.halfExtents, position: box.center, rotation: box.rotation, sensor: box.sensor, friction: box.friction, restitution: box.restitution }, `${entry.id}:dynamic-box:${index}`)))] }));
}
function collectRuntimeDynamicBodyEntries(result) {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    if (!scene)
        return [];
    result.root.updateMatrixWorld(true);
    const entries = [];
    for (const entity of Object.values(scene.entities)) {
        if (!entity.enabled)
            continue;
        const source = result.entities.get(entity.id);
        if (!source || source.parent !== result.root)
            continue;
        if (hasDescendantRigidBody(entity.id, scene))
            continue;
        const rigidBody = entity.components.find((component) => component.type === "rigid-body" && component.enabled);
        const colliders = entity.components.filter((component) => component.type === "collider" && component.enabled);
        const legacyDynamicCollider = colliders.find((component) => component.bodyType !== undefined && component.bodyType !== "fixed");
        const bodyType = rigidBody?.bodyType ?? legacyDynamicCollider?.bodyType;
        if (bodyType !== "fixed" &&
            bodyType !== "dynamic" &&
            bodyType !== "kinematicPosition" &&
            bodyType !== "kinematicVelocity") {
            continue;
        }
        if (bodyType === "fixed" && !rigidBody)
            continue;
        source.updateWorldMatrix(true, false);
        const position = new Vector3();
        const quaternion = new Quaternion();
        const scale = new Vector3();
        source.matrixWorld.decompose(position, quaternion, scale);
        const rotation = new Euler().setFromQuaternion(quaternion, "XYZ");
        const worldScale = [
            Math.abs(scale.x),
            Math.abs(scale.y),
            Math.abs(scale.z),
        ];
        const ownedColliders = collectRuntimeOwnedColliders(entity, scene, result);
        const ownerInverse = new Matrix4().copy(source.matrixWorld).invert();
        const boxes = ownedColliders.flatMap(({ entity: colliderEntity, component: collider }) => {
            if (collider.shape !== "box")
                return [];
            const center = vec3Or(collider.center, [0, 0, 0]);
            const halfExtents = vec3Or(collider.halfExtents, [0.5, 0.5, 0.5]);
            const colliderSource = result.entities.get(colliderEntity.id) ?? source;
            colliderSource.updateWorldMatrix(true, false);
            const relative = new Matrix4().multiplyMatrices(ownerInverse, colliderSource.matrixWorld);
            const relativePosition = new Vector3();
            const relativeQuaternion = new Quaternion();
            const relativeScale = new Vector3();
            relative.decompose(relativePosition, relativeQuaternion, relativeScale);
            const localCenter = new Vector3(...center).applyMatrix4(relative);
            localCenter.multiply(new Vector3(...worldScale));
            const localRotation = new Euler().setFromQuaternion(relativeQuaternion, "XYZ");
            return [
                {
                    center: [localCenter.x, localCenter.y, localCenter.z],
                    halfExtents: [
                        halfExtents[0] * Math.abs(relativeScale.x) * worldScale[0],
                        halfExtents[1] * Math.abs(relativeScale.y) * worldScale[1],
                        halfExtents[2] * Math.abs(relativeScale.z) * worldScale[2],
                    ],
                    rotation: [localRotation.x, localRotation.y, localRotation.z],
                    sensor: collider.isTrigger === true,
                    friction: numberOr(collider.friction, 0.8, 0),
                    restitution: numberOr(collider.restitution, 0.1, 0),
                },
            ];
        });
        const meshColliders = ownedColliders.filter(({ component }) => component.shape === "mesh");
        const meshCollider = meshColliders[0]?.component;
        const meshParts = meshColliders.flatMap(({ entity: colliderEntity }) => {
            const colliderSource = result.entities.get(colliderEntity.id);
            if (!colliderSource || !containsMesh(colliderSource))
                return [];
            colliderSource.updateWorldMatrix(true, false);
            const relative = new Matrix4().multiplyMatrices(ownerInverse, colliderSource.matrixWorld);
            const clone = colliderSource.clone(true);
            const relativePosition = new Vector3();
            const relativeQuaternion = new Quaternion();
            const relativeScale = new Vector3();
            relative.decompose(relativePosition, relativeQuaternion, relativeScale);
            clone.position.copy(relativePosition);
            clone.quaternion.copy(relativeQuaternion);
            clone.scale.copy(relativeScale);
            prepareColliderClone(clone, true);
            return [clone];
        });
        const mesh = meshParts.length === 0 ? null : new Group();
        if (mesh)
            mesh.add(...meshParts);
        const visual = source.clone(true);
        // Auto Collider sweeps what the body draws. A shape kept only for a Mesh
        // Collider is not drawn, and that collider reads it from its own clone.
        removeCollisionOnlyMeshes(visual);
        visual.position.set(0, 0, 0);
        visual.quaternion.identity();
        visual.scale.copy(scale);
        entries.push({
            id: entity.id,
            position: [position.x, position.y, position.z],
            rotation: [rotation.x, rotation.y, rotation.z],
            scale: worldScale,
            boxes,
            mesh,
            meshType: bodyType === "fixed" &&
                meshColliders.some(({ component }) => component.meshMode !== "convex")
                ? "trimesh"
                : "hull",
            meshSensor: meshCollider?.isTrigger === true,
            meshFriction: numberOr(meshCollider?.friction, 0.8, 0),
            meshRestitution: numberOr(meshCollider?.restitution, 0.1, 0),
            bodyType,
            autoColliders: rigidBody?.autoColliders ?? "none",
            sensor: rigidBody?.isTrigger ?? meshCollider?.isTrigger === true,
            friction: numberOr(rigidBody?.friction ?? meshCollider?.friction, 0.8, 0),
            restitution: numberOr(rigidBody?.restitution ?? meshCollider?.restitution, 0.1, 0),
            gravityScale: numberOr(rigidBody?.gravityScale ?? legacyDynamicCollider?.gravityScale, 1, -Infinity),
            linearDamping: numberOr(rigidBody?.linearDamping ?? legacyDynamicCollider?.linearDamping, 0, 0),
            angularDamping: numberOr(rigidBody?.angularDamping ?? legacyDynamicCollider?.angularDamping, 0, 0),
            canSleep: booleanOr(rigidBody?.canSleep, booleanOr(legacyDynamicCollider?.canSleep, true)),
            ccd: booleanOr(rigidBody?.ccd, booleanOr(legacyDynamicCollider?.ccd, false)),
            lockTranslations: booleanOr(rigidBody?.lockTranslations, booleanOr(legacyDynamicCollider?.lockTranslations, false)),
            lockRotations: booleanOr(rigidBody?.lockRotations, booleanOr(legacyDynamicCollider?.lockRotations, false)),
            source,
            visual,
        });
    }
    return entries;
}
function collectRuntimeOwnedColliders(owner, scene, result) {
    return Object.values(scene.entities).flatMap((candidate) => {
        if (!candidate.enabled || !isDescendantEntity(candidate.id, owner.id, scene)) {
            return [];
        }
        if (candidate.id !== owner.id && hasBodyBoundaryBetween(candidate.id, owner.id, scene)) {
            return [];
        }
        const source = result.entities.get(candidate.id);
        if (!source)
            return [];
        return candidate.components.flatMap((component) => {
            if (component.type !== "collider" ||
                !component.enabled ||
                (candidate.id !== owner.id && !isFixedCollider(component))) {
                return [];
            }
            return [{ entity: candidate, component }];
        });
    });
}
function hasBodyBoundaryBetween(entityId, ownerId, scene) {
    let current = scene.entities[entityId];
    while (current && current.id !== ownerId) {
        if (current.id !== entityId && hasEnabledBody(current))
            return true;
        current = current.parentId ? scene.entities[current.parentId] : undefined;
    }
    return false;
}
function hasEnabledBody(entity) {
    return (entity.components.some((component) => component.type === "rigid-body" && component.enabled) ||
        entity.components.some((component) => component.type === "collider" &&
            component.enabled &&
            component.bodyType !== undefined &&
            component.bodyType !== "fixed"));
}
function hasDescendantRigidBody(ownerId, scene) {
    return Object.values(scene.entities).some((candidate) => candidate.id !== ownerId &&
        isDescendantEntity(candidate.id, ownerId, scene) &&
        candidate.components.some((component) => component.type === "rigid-body" && component.enabled));
}
function isDescendantEntity(entityId, ancestorId, scene) {
    let current = scene.entities[entityId];
    while (current) {
        if (current.id === ancestorId)
            return true;
        current = current.parentId ? scene.entities[current.parentId] : undefined;
    }
    return false;
}
function disposeRuntimePhysicsClone(object) {
    if (!object)
        return;
    object.traverse((child) => {
        if (!(child instanceof Mesh))
            return;
        const materials = Array.isArray(child.material)
            ? child.material
            : [child.material];
        for (const material of materials)
            material.dispose();
    });
}
function collectRuntimeColliderEntries(result) {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    if (!scene)
        return [];
    result.root.updateMatrixWorld(true);
    const entries = [];
    for (const entity of Object.values(scene.entities)) {
        if (!entity.enabled)
            continue;
        const hasRigidBody = entity.components.some((component) => component.type === "rigid-body" && component.enabled);
        if (hasRigidBody)
            continue;
        if (findAncestorRigidBody(entity.id, scene))
            continue;
        const colliders = entity.components.filter((component) => component.type === "collider" && component.enabled && isFixedCollider(component));
        if (colliders.length === 0)
            continue;
        const source = result.entities.get(entity.id);
        if (!source)
            continue;
        source.updateWorldMatrix(true, false);
        const position = new Vector3();
        const quaternion = new Quaternion();
        const scale = new Vector3();
        source.matrixWorld.decompose(position, quaternion, scale);
        const rotation = new Euler().setFromQuaternion(quaternion, "XYZ");
        const worldScale = [
            Math.abs(scale.x),
            Math.abs(scale.y),
            Math.abs(scale.z),
        ];
        const boxes = colliders.flatMap((collider) => {
            if (collider.shape !== "box")
                return [];
            const center = vec3Or(collider.center, [0, 0, 0]);
            const halfExtents = vec3Or(collider.halfExtents, [0.5, 0.5, 0.5]);
            return [
                {
                    center: [
                        center[0] * worldScale[0],
                        center[1] * worldScale[1],
                        center[2] * worldScale[2],
                    ],
                    halfExtents: [
                        halfExtents[0] * worldScale[0],
                        halfExtents[1] * worldScale[1],
                        halfExtents[2] * worldScale[2],
                    ],
                    rotation: [0, 0, 0],
                    sensor: collider.isTrigger === true,
                    friction: numberOr(collider.friction, 0.8, 0),
                    restitution: numberOr(collider.restitution, 0.1, 0),
                },
            ];
        });
        const meshCollider = colliders.find((collider) => collider.shape === "mesh");
        let meshSource = null;
        if (meshCollider) {
            if (containsMesh(source)) {
                meshSource = source.clone(true);
            }
            else if (entity.modelNode) {
                // A shared-Model node draws nothing itself; its collider geometry
                // lives under the Model root's loaded object.
                meshSource = cloneModelNodeGeometry(result, entity.modelNode);
            }
        }
        const mesh = meshSource ? prepareColliderClone(meshSource) : null;
        entries.push({
            id: entity.id,
            position: [position.x, position.y, position.z],
            rotation: [rotation.x, rotation.y, rotation.z],
            scale: worldScale,
            boxes,
            mesh,
            meshType: meshCollider?.meshMode === "convex" ? "hull" : "trimesh",
            meshSensor: meshCollider?.isTrigger === true,
            meshFriction: numberOr(meshCollider?.friction, 0.8, 0),
            meshRestitution: numberOr(meshCollider?.restitution, 0.1, 0),
        });
    }
    return entries;
}
function isFixedCollider(component) {
    return component.bodyType === undefined || component.bodyType === "fixed";
}
function findAncestorRigidBody(entityId, scene) {
    let current = scene.entities[entityId];
    while (current?.parentId) {
        current = scene.entities[current.parentId];
        if (current?.components.some((component) => component.type === "rigid-body" && component.enabled)) {
            return current;
        }
    }
    return undefined;
}
function containsMesh(object) {
    let found = false;
    object.traverse((child) => {
        if (child instanceof Mesh)
            found = true;
    });
    return found;
}
/**
 * Collider geometry for a Mesh Collider on a shared-Model node: the node's
 * subtree cloned out of the Model root's loaded object, minus descendants
 * that are glTF nodes of their own — their colliders are their own
 * Entities' business. The proxy Entity's world transform places the result,
 * so the clone's own Transform is discarded by prepareColliderClone.
 */
function cloneModelNodeGeometry(result, modelNode) {
    const modelRoot = result.entities.get(modelNode.modelEntityId);
    if (!modelRoot)
        return null;
    let node = null;
    modelRoot.traverse((candidate) => {
        if (!node &&
            candidate.userData.xriftSourceNodeIndex === modelNode.sourceNodeIndex) {
            node = candidate;
        }
    });
    if (!node)
        return null;
    const clone = node.clone(true);
    const strays = [];
    clone.traverse((child) => {
        if (child !== clone &&
            typeof child.userData.xriftSourceNodeIndex === "number") {
            strays.push(child);
        }
    });
    for (const stray of strays)
        stray.removeFromParent();
    return containsMesh(clone) ? clone : null;
}
function prepareColliderClone(object, preserveRootTransform = false) {
    if (!preserveRootTransform) {
        object.position.set(0, 0, 0);
        object.rotation.set(0, 0, 0);
        object.scale.set(1, 1, 1);
    }
    // A node the Model pose hides (visible: false) is out of the world's sight
    // and out of its physics: drop it before visibility is forced back on for
    // Rapier's sweep below. A Mesh Renderer this Entity keeps undrawn for its
    // own Mesh Collider is the exception: its shape is what was asked for.
    const hidden = [];
    object.traverse((child) => {
        if (child === object || child.visible)
            return;
        if (isOwnCollisionOnlyMesh(object, child))
            return;
        hidden.push(child);
    });
    for (const child of hidden)
        child.removeFromParent();
    object.traverse((child) => {
        child.visible = true;
        if (!(child instanceof Mesh))
            return;
        const materials = Array.isArray(child.material)
            ? child.material.map((material) => material.clone())
            : child.material.clone();
        if (Array.isArray(materials)) {
            for (const material of materials)
                material.visible = false;
        }
        else {
            materials.visible = false;
        }
        child.material = materials;
    });
    return object;
}
/**
 * Whether `child` is a Mesh Renderer the Entity at `root` keeps, undrawn, for
 * its own Mesh Collider. One that belongs to an Entity further down is that
 * Entity's shape, and a sweep from above does not read it.
 */
function isOwnCollisionOnlyMesh(root, child) {
    if (child.userData.xriftCollisionOnlyMesh !== true ||
        root.userData.xriftStudioEntityId === undefined) {
        return false;
    }
    // Wrapper groups (Billboard, official wrappers) sit between an Entity and
    // its component objects, so the owner is the nearest Entity above.
    let owner = child.parent;
    while (owner &&
        owner !== root &&
        owner.userData.xriftStudioEntityId === undefined) {
        owner = owner.parent;
    }
    return owner === root;
}
function removeCollisionOnlyMeshes(object) {
    const shapes = [];
    object.traverse((child) => {
        if (child !== object && child.userData.xriftCollisionOnlyMesh === true) {
            shapes.push(child);
        }
    });
    for (const shape of shapes)
        shape.removeFromParent();
}
function runtimeGravity(result) {
    const settings = result.manifest.scenes[result.manifest.entryScene]?.settings;
    const physics = isRecord(settings?.physics) ? settings.physics : null;
    const gravity = numberOr(physics?.gravity, 9.81, 0);
    return [0, -gravity, 0];
}
function vec3Or(value, fallback, minimum = Number.NEGATIVE_INFINITY) {
    return Array.isArray(value) &&
        value.length === 3 &&
        value.every((entry) => typeof entry === "number" &&
            Number.isFinite(entry) &&
            entry >= minimum)
        ? [value[0], value[1], value[2]]
        : fallback;
}
function resolveRuntimePostprocessingSettings(value) {
    const settings = isRecord(value) ? value : {};
    const postprocessing = isRecord(settings.postprocessing)
        ? settings.postprocessing
        : null;
    const bloom = isRecord(postprocessing?.bloom) ? postprocessing.bloom : null;
    const hdr = isRecord(postprocessing?.hdr) ? postprocessing.hdr : null;
    const ao = isRecord(postprocessing?.ao) ? postprocessing.ao : null;
    const grading = isRecord(postprocessing?.grading)
        ? postprocessing.grading
        : null;
    const order = Array.isArray(postprocessing?.order)
        ? postprocessing.order.filter((entry) => entry === "bloom" || entry === "grading")
        : undefined;
    const minDistance = numberOr(ao?.minDistance, 0.005, 0);
    return {
        enabled: postprocessing?.enabled === true,
        ...(order ? { order } : {}),
        hdr: {
            enabled: hdr?.enabled !== false,
            toneMapping: hdr?.toneMapping === "none" ? "none" : "aces",
        },
        bloom: {
            enabled: bloom?.enabled !== false,
            threshold: numberOr(bloom?.threshold, 8, 0),
            strength: numberOr(bloom?.strength, 0.12, 0),
            radius: numberOr(bloom?.radius, 0.18, 0),
        },
        ao: {
            enabled: ao?.enabled !== false,
            radius: numberOr(ao?.radius, 8, 0.1),
            minDistance,
            maxDistance: Math.max(numberOr(ao?.maxDistance, 0.1, 0.001), minDistance + 0.001),
        },
        grading: {
            enabled: grading?.enabled === true,
            contrast: numberOr(grading?.contrast, 1, 0),
            saturation: numberOr(grading?.saturation, 1, 0),
            temperature: Math.min(1, numberOr(grading?.temperature, 0, -1)),
            tint: Math.min(1, numberOr(grading?.tint, 0, -1)),
        },
        exposure: numberOr(postprocessing?.exposure, 0.85, 0),
    };
}
function XriftRuntimePostprocessing({ result }) {
    const settings = useMemo(() => resolveRuntimePostprocessingSettings(result.manifest.scenes[result.manifest.entryScene]?.settings), [result]);
    return _jsx(ScenePostprocessing, { settings: settings });
}
function collectRuntimeMeshVisibilityTargets(result) {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    if (!scene)
        return [];
    const targets = [];
    for (const entity of Object.values(scene.entities)) {
        const entityRoot = result.entities.get(entity.id);
        if (!entityRoot)
            continue;
        for (const component of entity.components) {
            if (component.type !== "mesh" ||
                !component.enabled ||
                component.maxDistance === undefined ||
                !Number.isFinite(component.maxDistance)) {
                continue;
            }
            // Search recursively because billboard-y and official/Script wrappers
            // reparent an Entity's meshes beneath an intermediate group.
            const matched = [];
            entityRoot.traverse((candidate) => {
                if (matched.length === 0 &&
                    candidate.userData.xriftStudioComponentId === component.id) {
                    matched.push(candidate);
                }
            });
            const object = matched[0];
            if (!object)
                continue;
            targets.push({
                object,
                maxDistance: component.maxDistance,
                worldPosition: new Vector3(),
            });
        }
    }
    return targets;
}
/** Applies Mesh maxDistance every frame so Editor/Play/Classic share one cutoff. */
function XriftRuntimeMeshVisibility({ result }) {
    const targets = useMemo(() => collectRuntimeMeshVisibilityTargets(result), [result]);
    const cameraPosition = useMemo(() => new Vector3(), []);
    useFrame(({ camera }) => {
        camera.getWorldPosition(cameraPosition);
        for (const target of targets) {
            target.object.getWorldPosition(target.worldPosition);
            const visible = cameraPosition.distanceTo(target.worldPosition) <= target.maxDistance;
            if (target.object.visible !== visible)
                target.object.visible = visible;
        }
    });
    return null;
}
function collectRuntimeVegetationTargets(result) {
    const scene = result.manifest.scenes[result.manifest.entryScene];
    if (!scene)
        return [];
    const targets = [];
    const seen = new Set();
    for (const entity of Object.values(scene.entities)) {
        const root = result.entities.get(entity.id);
        if (!root)
            continue;
        const component = entity.components.find((candidate) => candidate.type === "vegetation-wind");
        if (!component || !component.enabled)
            continue;
        root.traverse((object) => {
            if (!(object instanceof Mesh) || seen.has(object))
                return;
            seen.add(object);
            const position = object.position.clone();
            const rotation = object.rotation.clone();
            let phase = 0;
            for (const character of `${entity.id}:${object.uuid}`) {
                phase = (phase * 31 + character.charCodeAt(0)) % 628;
            }
            targets.push({
                object,
                position,
                rotation,
                phase: phase / 100,
                componentEnabled: component.enabled,
            });
        });
    }
    return targets;
}
function XriftRuntimeVegetationWind({ result }) {
    const targets = useMemo(() => collectRuntimeVegetationTargets(result), [result]);
    const sceneSettings = result.manifest.scenes[result.manifest.entryScene]?.settings;
    const vegetation = isRecord(sceneSettings?.vegetation)
        ? sceneSettings.vegetation
        : null;
    const enabled = vegetation?.enabled !== false;
    const windStrength = numberOr(vegetation?.windStrength, 0.08, 0);
    const windSpeed = numberOr(vegetation?.windSpeed, 0.8, 0);
    const gustStrength = numberOr(vegetation?.gustStrength, 0.35, 0);
    useFrame((state) => {
        if (!enabled || targets.length === 0)
            return;
        const elapsed = state.clock.getElapsedTime();
        for (const target of targets) {
            if (!target.componentEnabled)
                continue;
            const wave = Math.sin(elapsed * windSpeed + target.phase) * 0.7 +
                Math.sin(elapsed * windSpeed * 0.37 + target.phase * 1.7) *
                    gustStrength;
            target.object.position.copy(target.position);
            target.object.position.x += wave * windStrength * 0.03;
            target.object.position.y +=
                Math.cos(elapsed * windSpeed * 0.63 + target.phase) *
                    windStrength *
                    0.01;
            target.object.rotation.copy(target.rotation);
            target.object.rotation.z += wave * windStrength * 0.35;
            target.object.rotation.x += wave * windStrength * 0.16;
        }
    });
    return null;
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function numberOr(value, fallback, minimum) {
    return typeof value === "number" && Number.isFinite(value) && value >= minimum
        ? value
        : fallback;
}
function XriftRuntimeTimeUniforms({ result }) {
    useFrame((state, delta) => {
        updateMToonMaterials(result.root, delta);
        advanceObjectTimeUniforms(result.root, state.clock.getElapsedTime());
    });
    return null;
}
function XriftRuntimeAnimations({ result }) {
    /**
     * One mixer per Entity, not one per clip.
     *
     * A behavior graph can pause, seek or switch the clip an Entity is playing,
     * and that only has a meaning when every clip on that Entity shares a mixer:
     * with one mixer per clip, "switch to clip 2" would leave clip 1 running on
     * its own timeline.
     */
    const entries = useMemo(() => {
        const scene = result.manifest.scenes[result.manifest.entryScene];
        if (!scene)
            return [];
        return Object.values(scene.entities).flatMap((entity) => {
            const target = result.entities.get(entity.id);
            const clips = result.animationClipsByEntity.get(entity.id) ?? [];
            if (!target || clips.length === 0)
                return [];
            /*
             * What plays, and how, comes only from the graph.
             *
             * v1 removed the Animation Component: one Component could name one clip,
             * and a Model whose motion is split across dozens of them had no way to
             * say "all of these". So loop and speed are per cue rather than per
             * Entity, and an Entity with clips gets a mixer whether or not anything
             * has started one yet — a graph can start a clip at any moment.
             */
            const cues = planInteractivityAnimationCues(result.interactionAnimationCuesByEntity.get(entity.id) ?? []).flatMap((plan) => {
                const clip = clips[plan.index];
                return clip ? [{ clip, ...plan }] : [];
            });
            return [
                {
                    entityId: entity.id,
                    target,
                    clips,
                    cues,
                    mixer: new AnimationMixer(target),
                    bridge: null,
                },
            ];
        });
    }, [result]);
    useEffect(() => {
        const cleanups = [];
        for (const entry of entries) {
            for (const cue of entry.cues) {
                const action = entry.mixer.clipAction(cue.clip);
                action.reset();
                action.clampWhenFinished = !cue.loop;
                action.setLoop(cue.loop ? LoopRepeat : LoopOnce, cue.loop ? Infinity : 1);
                action.timeScale = cue.speed;
                if (cue.startTime > 0)
                    action.time = cue.startTime;
                // `flow/setDelay` becomes mixer-clock scheduling rather than a timer, so
                // the wait stays in step with the same clock that advances the clip.
                if (cue.delaySeconds > 0) {
                    action.startAt(entry.mixer.time + cue.delaySeconds);
                }
                action.play();
            }
            // A bridge for every Entity that has clips. What it should play is not
            // known here — a graph can start any clip at any moment — so the bridge
            // carries no clip of its own and no owner id, and the cues above have
            // already started whatever begins with the world.
            const bridge = createXriftAnimationRuntimeBridge({
                componentId: "",
                clipNames: entry.clips.map((clip) => clip.name),
                clipIndex: 0,
                autoplay: false,
                speed: 1,
                loop: false,
            });
            const controller = createXriftAnimationMixerController({
                mixer: entry.mixer,
                clips: entry.clips,
                clipIndex: 0,
                loop: false,
                speed: 1,
            });
            const disconnect = bridge.connect(controller);
            const holder = entry.target.userData;
            holder[XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY] = bridge;
            entry.bridge = bridge;
            cleanups.push(() => {
                disconnect();
                controller.dispose();
                delete holder[XRIFT_ANIMATION_RUNTIME_USER_DATA_KEY];
                entry.bridge = null;
            });
        }
        return () => {
            for (const cleanup of cleanups)
                cleanup();
            for (const entry of entries) {
                entry.mixer.stopAllAction();
                entry.mixer.uncacheRoot(entry.mixer.getRoot());
            }
        };
    }, [entries]);
    useFrame((_, delta) => {
        for (const entry of entries) {
            entry.mixer.update(Math.min(delta, 0.1));
            entry.bridge?.sample();
        }
        // After the clips, so the springs follow this frame's animated parents.
        for (const springBones of result.springBones)
            springBones.update(delta);
    });
    return null;
}

export { XriftItem as X, XriftWorld as a };
