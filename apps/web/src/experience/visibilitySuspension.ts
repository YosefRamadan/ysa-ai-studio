/**
 * Tab-visibility suspension for the web bootstrap.
 *
 * When the tab is hidden the kernel is suspended, which pauses the engines
 * that implement pause/resume hooks (Motion, Scene, Cursor, Interaction) and
 * releases their frame loops. Returning to the tab resumes the kernel. The
 * platform visibility feeds inside MotionEngine still handle the raw rAF
 * lifecycle; this binding is the single engine-level suspend/resume path
 * described in RFC-001/IMPLEMENTATION_STATUS.
 */

/** Minimal kernel surface needed to pause and resume the runtime. */
export interface SuspendableKernel {
  suspend(): void;
  resume(): void;
}

/** Minimal document surface observed for visibility changes (injectable for tests). */
export interface VisibilityDocument {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

/**
 * Binds the kernel lifecycle to the document's visibility. If the document is
 * already hidden when bound, the kernel is suspended immediately.
 *
 * Returns a disposer that removes the listener; it does not change the current
 * kernel state (shutdown/disposal is handled by the runtime owner).
 */
export function bindVisibilitySuspension(
  runtime: { readonly kernel: SuspendableKernel },
  doc: VisibilityDocument = document,
): () => void {
  const sync = (): void => {
    if (doc.visibilityState === 'hidden') runtime.kernel.suspend();
    else runtime.kernel.resume();
  };
  if (doc.visibilityState === 'hidden') runtime.kernel.suspend();
  doc.addEventListener('visibilitychange', sync);
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    doc.removeEventListener('visibilitychange', sync);
  };
}
