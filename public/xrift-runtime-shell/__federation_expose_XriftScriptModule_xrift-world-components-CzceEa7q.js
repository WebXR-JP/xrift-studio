import { importShared } from './__federation_fn_import-Cv31_kr6.js';
import { X as XriftInteractable } from './interactable-DgWIm5Cf.js';
import { X as XriftSeat } from './seat-DS1wtnCt.js';

const shared = await importShared('@xrift/world-components');
const namespace = {
  ...shared,
  Seat: XriftSeat,
  Interactable: XriftInteractable
};

export { namespace };
