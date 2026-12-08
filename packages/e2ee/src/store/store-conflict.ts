import { StoreError } from './store-error'

/** The stored state changed since it was read: read it again. */
export class StoreConflict extends StoreError {}
