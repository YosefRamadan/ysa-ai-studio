/**
 * Document-level signals emitted by the boot sequence (bootstrap.ts) and
 * consumed by progressive-enhancement code such as the intro reveal
 * controller. Kept in a tiny module so neither side depends on the other.
 */
export const BOOT_EVENTS = Object.freeze({
  /** The boot overlay has started fading out; hero intro animations can play. */
  leaving: 'ysa:boot-leaving',
  /** The boot overlay will not play a normal exit (error, timeout, repeat visit). */
  cancelled: 'ysa:boot-cancelled',
});

export function emitBootEvent(name: string): void {
  if (typeof document === 'undefined') return;
  document.dispatchEvent(new CustomEvent(name));
}
