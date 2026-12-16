import { importShared } from './__federation_fn_import-Cv31_kr6.js';

/** Keep late-loaded/replaced children in the official raycaster's layer.
 * Object3D child events avoid traversing every model on every frame. */
function trackInteractionLayer(root, layer) {
    const previous = new Map();
    const added = (event) => attach(event.child);
    const removed = (event) => detach(event.child);
    function attach(object) {
        if (previous.has(object))
            return;
        previous.set(object, object.layers.isEnabled(layer));
        object.layers.enable(layer);
        object.addEventListener("childadded", added);
        object.addEventListener("childremoved", removed);
        object.children.forEach(attach);
    }
    function detach(object) {
        if (!previous.has(object))
            return;
        object.removeEventListener("childadded", added);
        object.removeEventListener("childremoved", removed);
        object.children.forEach(detach);
        if (!previous.get(object))
            object.layers.disable(layer);
        previous.delete(object);
    }
    attach(root);
    return () => detach(root);
}

const {jsx:_jsx} = await importShared('react/jsx-runtime');

const {useEffect,useRef} = await importShared('react');

const {Interactable,LAYERS} = await importShared('@xrift/world-components');
/** Preserve official registration, metadata and callbacks, including enabled. */
function XriftInteractable({ children, ...props }) {
    const content = useRef(null);
    useEffect(() => {
        if (content.current)
            return trackInteractionLayer(content.current, LAYERS.INTERACTABLE);
    }, []);
    return _jsx(Interactable, { ...props, children: _jsx("group", { ref: content, children: children }) });
}

export { XriftInteractable as X, trackInteractionLayer as t };
