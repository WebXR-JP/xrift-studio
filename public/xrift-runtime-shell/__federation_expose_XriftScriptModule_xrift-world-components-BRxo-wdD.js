import { importShared } from './__federation_fn_import-DoFQjxz0.js';
import { X as XriftInteractable } from './interactable-6MYRqISZ.js';
import { X as XriftSeat } from './seat-MloJAyqT.js';

const shared = await importShared('@xrift/world-components');
const namespace = {
  ...shared,
  Seat: XriftSeat,
  Interactable: XriftInteractable
};

export { namespace };
