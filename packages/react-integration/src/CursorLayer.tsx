import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { CursorSnapshot } from '@ysa/cursor-engine';
import { useRuntime } from './context';

export interface CursorLayerProps {
  readonly className?: string;
}

/**
 * Cursor Engine binding (RFC-008 / RFC-011). Renders the two cursor layers
 * once at the document root and writes transforms straight to the DOM from the
 * engine's per-frame snapshot — zero React re-renders while the pointer moves.
 *
 * Visibility is controlled by `html[data-cursor="custom"]`, which the engine
 * sets only while the custom cursor is enabled and actually visible. The
 * hovered target's semantic role is mirrored to `html[data-cursor-role]`
 * (`cta` / `link` / `interactive` / `text`) so the stylesheet can give the
 * ring and dot a distinct, calm state per context. Without JavaScript (or on
 * touch / reduced motion) the layer stays hidden and the native cursor is
 * untouched.
 */
export function CursorLayer({ className }: CursorLayerProps): ReactNode {
  const runtime = useRuntime();
  const ringRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ring = ringRef.current;
    const dot = dotRef.current;
    const cursor = runtime?.engines.cursor;
    if (!runtime || !cursor || !ring || !dot) return;

    const apply = (snapshot: CursorSnapshot): void => {
      // The dot contracts slightly on press — a quiet confirmation that the
      // press landed; the ring scale already carries the main compression.
      const dotScale = snapshot.pressed ? 0.6 : 1;
      dot.style.transform = `translate3d(${snapshot.pointerX}px, ${snapshot.pointerY}px, 0) translate(-50%, -50%) scale(${dotScale})`;
      ring.style.transform = `translate3d(${snapshot.ringX}px, ${snapshot.ringY}px, 0) translate(-50%, -50%) scale(${snapshot.ringScale})`;
    };

    apply(cursor.getSnapshot());
    return cursor.subscribe(apply);
  }, [runtime]);

  return (
    <div className={className ? `ysa-cursor ${className}` : 'ysa-cursor'} aria-hidden="true">
      <div ref={ringRef} className="ysa-cursor__ring" />
      <div ref={dotRef} className="ysa-cursor__dot" />
    </div>
  );
}
