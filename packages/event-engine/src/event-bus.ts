/**
 * Event Engine (RFC-004).
 *
 * Scope implemented in this slice:
 *  - immutable events, priority-ordered synchronous dispatch (stable FIFO per priority)
 *  - exact, single-segment wildcard and trailing-descendant patterns
 *  - namespace cleanup, `once` subscriptions, pause/resume queueing
 *  - bounded history, error isolation, slow-subscriber and dispatch diagnostics
 *
 * Deferred until a real consumer requires them (see docs/IMPLEMENTATION_STATUS.md):
 *  - middleware pipeline, delayed/recurring schedules, retry strategy, dead-letter queue.
 */

export enum EventPriority {
  Critical = 0,
  High = 1,
  Normal = 2,
  Low = 3,
  Background = 4,
}

export interface AppEvent<T = unknown> {
  readonly id: string;
  readonly type: string;
  readonly payload: T;
  readonly timestamp: number;
  /** Halts delivery to remaining subscribers for this dispatch only. */
  readonly stopPropagation: () => void;
}

export type EventHandler<T = unknown> = (event: AppEvent<T>) => void;

export interface SubscribeOptions {
  readonly priority?: EventPriority;
  readonly namespace?: string;
  readonly once?: boolean;
}

export interface EventBusOptions {
  readonly historyLimit?: number;
  readonly queueLimit?: number;
  readonly slowSubscriberMs?: number;
  readonly now?: () => number;
  readonly onError?: (error: unknown, event: AppEvent) => void;
}

export interface EventDiagnostics {
  readonly emitted: number;
  readonly dispatched: number;
  readonly queued: number;
  readonly dropped: number;
  readonly paused: boolean;
  readonly subscriberErrors: number;
  readonly slowSubscribers: number;
  readonly averageDispatchMs: number;
  readonly historySize: number;
  readonly activeSubscriptions: number;
}

interface Subscription {
  readonly id: number;
  readonly pattern: string;
  readonly regex: RegExp;
  readonly handler: EventHandler<unknown>;
  readonly priority: EventPriority;
  readonly namespace: string | undefined;
  readonly once: boolean;
  readonly order: number;
  active: boolean;
}

interface DispatchControl {
  stopped: boolean;
}

const DEFAULT_HISTORY_LIMIT = 200;
const DEFAULT_QUEUE_LIMIT = 1000;
const DEFAULT_SLOW_SUBSCRIBER_MS = 16;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Pattern grammar:
 *  - `*`               matches every event type
 *  - `theme.changed`   exact match
 *  - `theme.*`         trailing wildcard: matches any descendant (`theme.changed`, `theme.a.b`)
 *  - `scene.*.ready`   single-segment wildcard in the middle
 */
function compilePattern(pattern: string): RegExp {
  if (pattern === '*') return /^.*$/;
  const segments = pattern.split('.');
  const last = segments[segments.length - 1];
  if (last === '*') {
    const prefix = segments.slice(0, -1).map(escapeRegExp).join('\\.');
    return new RegExp(`^${prefix}\\..+$`);
  }
  const body = segments.map((segment) => (segment === '*' ? '[^.]+' : escapeRegExp(segment)));
  return new RegExp(`^${body.join('\\.')}$`);
}

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const key of Object.getOwnPropertyNames(value)) {
    const child = (value as Record<string, unknown>)[key];
    if (child !== null && typeof child === 'object') deepFreeze(child);
  }
  return value;
}

export class EventBus {
  private readonly subscriptions: Subscription[] = [];
  private readonly patterns = new Map<string, RegExp>();
  private readonly queue: Array<{ event: AppEvent; control: DispatchControl }> = [];
  private readonly history: AppEvent[] = [];
  private readonly historyLimit: number;
  private readonly queueLimit: number;
  private readonly slowSubscriberMs: number;
  private readonly now: () => number;
  private readonly onError: ((error: unknown, event: AppEvent) => void) | undefined;

  private nextSubscriptionId = 1;
  private nextOrder = 1;
  private nextEventId = 1;
  private paused = false;
  private emitted = 0;
  private dispatched = 0;
  private dropped = 0;
  private subscriberErrors = 0;
  private slowSubscribers = 0;
  private totalDispatchMs = 0;

  constructor(options: EventBusOptions = {}) {
    this.historyLimit = options.historyLimit ?? DEFAULT_HISTORY_LIMIT;
    this.queueLimit = options.queueLimit ?? DEFAULT_QUEUE_LIMIT;
    this.slowSubscriberMs = options.slowSubscriberMs ?? DEFAULT_SLOW_SUBSCRIBER_MS;
    this.now = options.now ?? (() => Date.now());
    this.onError = options.onError;
  }

  subscribe<T = unknown>(
    type: string,
    handler: EventHandler<T>,
    options: SubscribeOptions = {},
  ): () => void {
    const regex = this.patterns.get(type) ?? compilePattern(type);
    this.patterns.set(type, regex);
    const subscription: Subscription = {
      id: this.nextSubscriptionId++,
      pattern: type,
      regex,
      handler: handler as EventHandler<unknown>,
      priority: options.priority ?? EventPriority.Normal,
      namespace: options.namespace,
      once: options.once ?? false,
      order: this.nextOrder++,
      active: true,
    };
    this.subscriptions.push(subscription);
    return () => this.removeSubscription(subscription);
  }

  once<T = unknown>(
    type: string,
    handler: EventHandler<T>,
    options: Omit<SubscribeOptions, 'once'> = {},
  ): () => void {
    return this.subscribe(type, handler, { ...options, once: true });
  }

  emit<T = unknown>(type: string, payload?: T): AppEvent<T> {
    const control: DispatchControl = { stopped: false };
    const event: AppEvent<T> = Object.freeze({
      id: `evt-${this.nextEventId++}`,
      type,
      payload: deepFreeze(payload as T),
      timestamp: this.now(),
      stopPropagation: () => {
        control.stopped = true;
      },
    });
    this.emitted += 1;
    this.remember(event);
    if (this.paused) {
      if (this.queue.length >= this.queueLimit) {
        this.dropped += 1;
        return event;
      }
      this.queue.push({ event: event as AppEvent, control });
      return event;
    }
    this.dispatch(event, control);
    return event;
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    while (!this.paused && this.queue.length > 0) {
      const next = this.queue.shift();
      if (next) this.dispatch(next.event, next.control);
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  clearNamespace(namespace: string): number {
    let removed = 0;
    for (const subscription of this.subscriptions) {
      if (subscription.active && subscription.namespace === namespace) {
        subscription.active = false;
        removed += 1;
      }
    }
    this.compact();
    return removed;
  }

  getHistory(): readonly AppEvent[] {
    return this.history;
  }

  diagnostics(): EventDiagnostics {
    return {
      emitted: this.emitted,
      dispatched: this.dispatched,
      queued: this.queue.length,
      dropped: this.dropped,
      paused: this.paused,
      subscriberErrors: this.subscriberErrors,
      slowSubscribers: this.slowSubscribers,
      averageDispatchMs: this.dispatched === 0 ? 0 : this.totalDispatchMs / this.dispatched,
      historySize: this.history.length,
      activeSubscriptions: this.subscriptions.length,
    };
  }

  private dispatch(event: AppEvent, control: DispatchControl): void {
    const startedAt = this.now();
    this.dispatched += 1;
    const matches = this.subscriptions
      .filter((subscription) => subscription.active && subscription.regex.test(event.type))
      .sort((a, b) => a.priority - b.priority || a.order - b.order);

    for (const subscription of matches) {
      if (control.stopped) break;
      if (!subscription.active) continue;
      if (subscription.once) this.removeSubscription(subscription);
      const handlerStartedAt = this.now();
      try {
        subscription.handler(event);
      } catch (error) {
        this.subscriberErrors += 1;
        this.onError?.(error, event);
      }
      if (this.now() - handlerStartedAt > this.slowSubscriberMs) this.slowSubscribers += 1;
    }
    this.totalDispatchMs += this.now() - startedAt;
  }

  private remember(event: AppEvent): void {
    this.history.push(event);
    if (this.history.length > this.historyLimit) this.history.shift();
  }

  private removeSubscription(subscription: Subscription): void {
    if (!subscription.active) return;
    subscription.active = false;
    this.compact();
  }

  private compact(): void {
    for (let index = this.subscriptions.length - 1; index >= 0; index -= 1) {
      if (!this.subscriptions[index]?.active) this.subscriptions.splice(index, 1);
    }
  }
}
