import { importShared } from './__federation_fn_import-XWDrd14C.js';
import { X as XriftInteractable } from './interactable-WLjhccgL.js';
import { X as XriftSeat } from './seat-B-vryTHN.js';

const shared = await importShared('@xrift/world-components');
const namespace = {
  ...shared,
  Seat: XriftSeat,
  Interactable: XriftInteractable
};

export { namespace };
