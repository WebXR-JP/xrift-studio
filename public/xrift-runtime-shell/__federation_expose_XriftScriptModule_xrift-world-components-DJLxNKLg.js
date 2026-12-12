import { importShared } from './__federation_fn_import-D_86DF1j.js';
import { X as XriftInteractable } from './interactable--FjLS0WU.js';
import { X as XriftSeat } from './seat-cFe4HLVo.js';

const shared = await importShared('@xrift/world-components');
const namespace = {
  ...shared,
  Seat: XriftSeat,
  Interactable: XriftInteractable
};

export { namespace };
