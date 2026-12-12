import { importShared } from './__federation_fn_import-D_86DF1j.js';
import { t as trackInteractionLayer } from './interactable--FjLS0WU.js';

const {jsx:_jsx} = await importShared('react/jsx-runtime');

const {useEffect,useRef} = await importShared('react');

const {Seat,LAYERS} = await importShared('@xrift/world-components');
/** Keep asynchronously loaded seat models reachable by the platform raycaster.
 * The official Seat retains ownership of registration, occupancy and Vehicle input.
 */
function XriftSeat({ children, ...props }) {
    const content = useRef(null);
    useEffect(() => {
        if (content.current)
            return trackInteractionLayer(content.current, LAYERS.INTERACTABLE);
    }, []);
    return _jsx(Seat, { ...props, children: _jsx("group", { ref: content, children: children }) });
}

export { XriftSeat as X };
