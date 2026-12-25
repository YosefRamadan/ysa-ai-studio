import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '@ysa/event-engine';
import { createTestPlatform } from '@ysa/platform';
import {
  DEFAULT_THEMES,
  THEME_ATTRIBUTE,
  THEME_BOOT_SCRIPT,
  THEME_EVENTS,
  THEME_STORAGE_KEY,
  THEME_TRANSITION_CLASS,
  ThemeEngine,
} from './index';
import type { AccessibilityState, ThemeChangedPayload, ThemeMode, ThemePreference } from './index';

function setup(options: { reducedMotion?: boolean; darkScheme?: boolean } = {}) {
  const harness = createTestPlatform(options);
  const events = new EventBus();
  const stateCalls: Array<{ preference: ThemePreference; resolved: ThemeMode }> = [];
  const a11yCalls: AccessibilityState[] = [];
  const engine = new ThemeEngine({
    dom: harness.platform.dom,
    storage: harness.platform.storage,
    mediaQuery: harness.platform.mediaQuery,
    events,
    state: {
      setTheme: (preference, resolved) => stateCalls.push({ preference, resolved }),
      setAccessibility: (state) => a11yCalls.push(state),
    },
  });
  return { harness, events, engine, stateCalls, a11yCalls };
}

describe('ThemeEngine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('boots into Obsidian Cinema by default and applies it to the root element', () => {
    const { harness, engine, stateCalls } = setup();
    engine.initialize();

    expect(engine.getResolvedTheme()).toBe('obsidian');
    expect(harness.dom.attributes.get(THEME_ATTRIBUTE)).toBe('obsidian');
    expect(harness.dom.styles.get('color-scheme')).toBe('dark');
    expect(engine.getTokens()).toBe(DEFAULT_THEMES.obsidian);
    expect(engine.getSnapshot()).toEqual({
      preference: 'obsidian',
      resolved: 'obsidian',
      accessibility: { reducedMotion: false, highContrast: false, reducedTransparency: false },
    });
    expect(stateCalls).toEqual([{ preference: 'obsidian', resolved: 'obsidian' }]);
  });

  it('restores a persisted preference before anything paints', () => {
    const { harness, engine } = setup();
    harness.storage.set(THEME_STORAGE_KEY, 'slate');
    engine.initialize();

    expect(engine.getResolvedTheme()).toBe('slate');
    expect(engine.getPreference()).toBe('slate');
    expect(harness.dom.attributes.get(THEME_ATTRIBUTE)).toBe('slate');
    expect(harness.dom.styles.get('color-scheme')).toBe('light');
  });

  it('follows the OS colour scheme while preference is "system" and reacts to live changes', () => {
    const { harness, events, engine } = setup({ darkScheme: false });
    harness.storage.set(THEME_STORAGE_KEY, 'system');
    const changed: ThemeChangedPayload[] = [];
    events.subscribe<ThemeChangedPayload>(THEME_EVENTS.changed, (event) =>
      changed.push(event.payload),
    );
    engine.initialize();

    expect(engine.getResolvedTheme()).toBe('slate');

    harness.media.set('(prefers-color-scheme: dark)', true);
    expect(engine.getResolvedTheme()).toBe('obsidian');
    expect(harness.dom.attributes.get(THEME_ATTRIBUTE)).toBe('obsidian');
    expect(changed).toEqual([{ theme: 'obsidian', previous: 'slate', preference: 'system' }]);
  });

  it('ignores OS scheme changes when an explicit theme is selected', () => {
    const { harness, engine } = setup({ darkScheme: true });
    engine.initialize();
    harness.media.set('(prefers-color-scheme: dark)', false);
    expect(engine.getResolvedTheme()).toBe('obsidian');
  });

  it('switches theme, persists it, emits an event and runs the timed color transition', () => {
    const { harness, events, engine, stateCalls } = setup();
    engine.initialize();
    const changed: ThemeChangedPayload[] = [];
    events.subscribe<ThemeChangedPayload>(THEME_EVENTS.changed, (event) =>
      changed.push(event.payload),
    );
    const listener = vi.fn();
    engine.subscribe(listener);

    engine.setTheme('slate');

    expect(harness.storage.get(THEME_STORAGE_KEY)).toBe('slate');
    expect(harness.dom.attributes.get(THEME_ATTRIBUTE)).toBe('slate');
    expect(harness.dom.styles.get('color-scheme')).toBe('light');
    expect(harness.dom.classes.has(THEME_TRANSITION_CLASS)).toBe(true);
    expect(changed).toEqual([{ theme: 'slate', previous: 'obsidian', preference: 'slate' }]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(stateCalls.at(-1)).toEqual({ preference: 'slate', resolved: 'slate' });

    vi.advanceTimersByTime(850);
    expect(harness.dom.classes.has(THEME_TRANSITION_CLASS)).toBe(false);
  });

  it('never animates theme switches when reduced motion is requested', () => {
    const { harness, engine } = setup({ reducedMotion: true });
    engine.initialize();

    expect(engine.getAccessibilityState().reducedMotion).toBe(true);
    engine.setTheme('slate');

    expect(harness.dom.classes.has(THEME_TRANSITION_CLASS)).toBe(false);
    expect(harness.dom.attributes.get(THEME_ATTRIBUTE)).toBe('slate');
  });

  it('tracks OS accessibility preference changes and notifies listeners and state', () => {
    const { harness, events, engine, a11yCalls } = setup();
    engine.initialize();
    const listener = vi.fn();
    engine.subscribe(listener);
    const eventsSeen: AccessibilityState[] = [];
    events.subscribe<AccessibilityState>(THEME_EVENTS.a11yChanged, (event) =>
      eventsSeen.push(event.payload),
    );

    harness.media.set('(prefers-contrast: more)', true);
    harness.media.set('(prefers-reduced-transparency: reduce)', true);
    harness.media.set('(prefers-reduced-motion: reduce)', true);

    expect(engine.getAccessibilityState()).toEqual({
      reducedMotion: true,
      highContrast: true,
      reducedTransparency: true,
    });
    expect(listener).toHaveBeenCalledTimes(3);
    expect(eventsSeen.at(-1)?.reducedMotion).toBe(true);
    expect(a11yCalls.at(-1)?.highContrast).toBe(true);
  });

  it('toggles between explicit themes and rejects invalid input', () => {
    const { engine } = setup();
    expect(() => engine.setTheme('slate')).toThrow(/initialized/);
    engine.initialize();
    engine.toggleTheme();
    expect(engine.getPreference()).toBe('slate');
    engine.toggleTheme();
    expect(engine.getPreference()).toBe('obsidian');
    expect(() => engine.setTheme('neon' as ThemePreference)).toThrow(/Unknown theme/);
  });

  it('synchronizes external (cross-tab) preference changes', () => {
    const { harness, engine } = setup();
    engine.initialize();
    engine.handleExternalPreferenceChange('slate');
    expect(engine.getResolvedTheme()).toBe('slate');
    expect(harness.dom.attributes.get(THEME_ATTRIBUTE)).toBe('slate');
    engine.handleExternalPreferenceChange('slate');
    expect(engine.getPreference()).toBe('slate');
  });

  it('stops observing media queries and clears timers after dispose', () => {
    const { harness, engine } = setup();
    engine.initialize();
    engine.setTheme('slate');
    engine.dispose();
    vi.advanceTimersByTime(1000);
    harness.media.set('(prefers-contrast: more)', true);
    harness.media.set('(prefers-reduced-motion: reduce)', true);
    expect(harness.dom.attributes.get(THEME_ATTRIBUTE)).toBe('slate');
    expect(harness.dom.classes.has(THEME_TRANSITION_CLASS)).toBe(false);
    expect(engine.getAccessibilityState().highContrast).toBe(false);
  });

  it('ships an inline boot script that resolves the persisted preference pre-paint', () => {
    expect(THEME_BOOT_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_BOOT_SCRIPT).toContain(THEME_ATTRIBUTE);
    expect(THEME_BOOT_SCRIPT).toContain("'obsidian'");
    expect(THEME_BOOT_SCRIPT).toContain("'slate'");
    expect(THEME_BOOT_SCRIPT).toContain('prefers-color-scheme: dark');
  });
});
