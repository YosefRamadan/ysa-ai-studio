export interface CursorRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Semantic role of a cursor target. The UI layer uses it (via the root
 * `data-cursor-role` attribute) to give the ring and dot a distinct state:
 * CTA, link, generic interactive area or readable text.
 */
export type CursorRole = 'cta' | 'link' | 'interactive' | 'text';

/**
 * Defaults applied when a target declares a role. Priorities are spaced so a
 * nested link/button always wins over the text or surface that contains it;
 * `interactive` is the copy-style button, `cta` the primary action.
 */
export const CURSOR_ROLE_DEFAULTS: Readonly<
  Record<CursorRole, { readonly priority: number; readonly hoverScale: number }>
> = Object.freeze({
  cta: Object.freeze({ priority: 30, hoverScale: 1.7 }),
  link: Object.freeze({ priority: 20, hoverScale: 1.35 }),
  interactive: Object.freeze({ priority: 15, hoverScale: 1.2 }),
  text: Object.freeze({ priority: 5, hoverScale: 0.55 }),
});

export interface MagneticTargetOptions {
  readonly id: string;
  /** Reads the target's current viewport rect. Called only when rects are refreshed. */
  readonly getRect: () => CursorRect;
  /** Distance (px) outside the rect where attraction begins. Default 56. */
  readonly radius?: number;
  /** Maximum pull toward the target center, 0..1. Default 0.22. */
  readonly strength?: number;
  /** Higher priority wins when magnetic zones overlap. Defaults to the role's preset. */
  readonly priority?: number;
  /** Ring scale hint while hovering this target. Defaults to the role's preset. */
  readonly hoverScale?: number;
  /**
   * Semantic role. A target registered without a role keeps the legacy
   * defaults (priority 0, hoverScale 1.55) and reports the `cta` role.
   */
  readonly role?: CursorRole;
}

export interface MagneticTarget {
  readonly id: string;
  readonly role: CursorRole;
  readonly radius: number;
  readonly strength: number;
  readonly priority: number;
  readonly hoverScale: number;
  rect: CursorRect;
  readonly getRect: () => CursorRect;
}

export interface MagneticEvaluation {
  readonly targetId: string | null;
  readonly role: CursorRole | null;
  readonly hovered: boolean;
  readonly x: number;
  readonly y: number;
  readonly hoverScale: number;
}

interface Entry {
  target: MagneticTarget;
  insertedAt: number;
}

export const MAGNETIC_DEFAULTS = Object.freeze({
  radius: 56,
  strength: 0.22,
  priority: 0,
  hoverScale: 1.55,
});

/**
 * MagneticField (RFC-008).
 *
 * Targets register with a geometry reader; rects are cached and refreshed
 * explicitly (on registration, resize, scroll) so the per-frame evaluation is
 * allocation-free and never forces synchronous layout.
 */
export class MagneticField {
  private readonly entries = new Map<string, Entry>();
  private cursor = 0;

  add(options: MagneticTargetOptions): () => void {
    if (this.entries.has(options.id)) {
      throw new Error(`Magnetic target "${options.id}" is already registered.`);
    }
    const roleDefaults = options.role ? CURSOR_ROLE_DEFAULTS[options.role] : null;
    const target: MagneticTarget = {
      id: options.id,
      role: options.role ?? 'cta',
      radius: Math.max(0, options.radius ?? MAGNETIC_DEFAULTS.radius),
      strength: clamp01(options.strength ?? MAGNETIC_DEFAULTS.strength),
      priority: options.priority ?? roleDefaults?.priority ?? MAGNETIC_DEFAULTS.priority,
      hoverScale: options.hoverScale ?? roleDefaults?.hoverScale ?? MAGNETIC_DEFAULTS.hoverScale,
      getRect: options.getRect,
      rect: options.getRect(),
    };
    this.entries.set(options.id, { target, insertedAt: (this.cursor += 1) });
    return () => {
      this.remove(options.id);
    };
  }

  remove(id: string): void {
    this.entries.delete(id);
  }

  refresh(id?: string): void {
    if (id !== undefined) {
      const entry = this.entries.get(id);
      if (entry) entry.target.rect = entry.target.getRect();
      return;
    }
    for (const entry of this.entries.values()) entry.target.rect = entry.target.getRect();
  }

  size(): number {
    return this.entries.size;
  }

  list(): MagneticTarget[] {
    return [...this.entries.values()].map((entry) => entry.target);
  }

  clear(): void {
    this.entries.clear();
  }

  /**
   * Evaluates the magnetic influence at a pointer position.
   * Returns the pulled coordinates and whether the pointer is over a target.
   */
  evaluate(x: number, y: number): MagneticEvaluation {
    let best: MagneticTarget | null = null;
    let bestScore = -Infinity;
    let bestInfluence = 0;
    let bestInside = false;

    for (const entry of this.entries.values()) {
      const target = entry.target;
      const rect = target.rect;
      const inside =
        x >= rect.left &&
        x <= rect.left + rect.width &&
        y >= rect.top &&
        y <= rect.top + rect.height;

      const dx = Math.max(rect.left - x, 0, x - (rect.left + rect.width));
      const dy = Math.max(rect.top - y, 0, y - (rect.top + rect.height));
      const distance = Math.hypot(dx, dy);
      if (distance > target.radius) continue;

      const influence = target.radius === 0 ? (inside ? 1 : 0) : 1 - distance / target.radius;
      // A target the pointer is inside always beats a neighbour's magnetic
      // halo reaching in. Among targets under the pointer, higher role
      // priority wins (link over text, CTA over surface); outside, priority
      // then proximity decide.
      const score = (inside ? 1000 : 0) + target.priority * 10 + influence;
      if (score > bestScore) {
        best = target;
        bestScore = score;
        bestInfluence = influence;
        bestInside = inside;
      }
    }

    if (!best) {
      return { targetId: null, role: null, hovered: false, x, y, hoverScale: 1 };
    }

    const rect = best.rect;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const pull = best.strength * (bestInside ? 1 : bestInfluence);
    return {
      targetId: best.id,
      role: best.role,
      hovered: bestInside,
      x: x + (centerX - x) * pull,
      y: y + (centerY - y) * pull,
      hoverScale: best.hoverScale,
    };
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
