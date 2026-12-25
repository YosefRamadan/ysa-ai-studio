# RFC-002: Theme Engine Architecture

> **Implementation note (2026-12-23):** Implemented: typed design tokens (SSOT in `@ysa/theme-engine`) compiled to CSS custom properties, Obsidian (default dark) and Slate (light) themes, `ThemeEngine` (preference resolution, persistence, cross-tab sync, `data-theme` without React re-renders, OS accessibility observation), and the pre-paint boot script. Deferred: programmatic token overrides, runtime palette generation, brand skins. Tailwind is not used; components consume CSS variables. Full matrix in [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md), rationale in [ADR-0004](./adr/0004-css-design-token-pipeline.md).

**Author:** Principal Frontend Architect  
**Status:** Proposed (partially implemented; see note above)  
**Date:** Current  
**Area:** Core Architecture / Visual Identity  

---

## 1. Goals

The Theme Engine is not a simple "dark/light mode" switch. It is the centralized nervous system for the entire visual and atmospheric identity of YSA STUDIO. 

**Problems Solved:**
- **The Sync Problem:** Synchronizing DOM styling (Tailwind/CSS) with WebGL environments (Three.js materials, fog, and lighting) so they feel like one cohesive reality.
- **Flash of Unstyled Content (FOUC):** Eliminating the flicker that occurs when a site loads in a default theme before hydrating the user's saved preference.
- **The Performance Problem:** Changing themes or dynamic colors in React often triggers massive component tree re-renders. The Theme Engine bypasses React entirely for performance.
- **The Accessibility Gap:** Automatically adapting the visual language when users request high contrast, reduced motion, or reduced transparency at the OS level.

The Theme Engine must exist to guarantee that every pixel, whether rendered by the browser's HTML engine or the GPU's WebGL pipeline, speaks the exact same design language seamlessly.

---

## 2. Responsibilities

The Theme Engine maintains absolute authority over the following domains:

- **Color System:** Managing primary palettes, semantic backgrounds, and accessibility-compliant text contrasts.
- **Typography:** Fluid typographic scaling, weight adjustments, and line-height tokens.
- **Gradients & Glow:** Defining the spread, opacity, and color stops of environmental lighting.
- **Glass & Blur:** Controlling the intensity of backdrop filters and frosted aesthetics.
- **Elevation & Shadows:** Managing the depth perception of the UI through multi-layered box-shadows.
- **Spacing & Radius Scales:** Enforcing the Fibonacci-based spacing and border-radius systems.
- **Motion Preferences:** Intercepting OS-level `prefers-reduced-motion` and propagating it.
- **Accessibility Preferences:** Adapting UI elements for `prefers-contrast` and `prefers-reduced-transparency`.

---

## 3. Theme Tokens

Design tokens are the vocabulary of the Theme Engine. They map abstract intentions to concrete values.

- **Primary / Secondary:** The core brand colors. Used extremely sparingly to maintain luxury.
- **Accent:** Colors reserved strictly for interactive feedback and confirmation.
- **Surface:** The colors of cards, modals, and floating elements. They react to elevation.
- **Background:** The absolute bottom layer of the environment.
- **Text:** Tiered typography colors (e.g., Primary 100%, Muted 60%, Disabled 30%).
- **Border:** Subtle delineators for surfaces, often utilizing low-opacity white/black.
- **Glow:** Tokens dictating the spread and intensity of artificial light sources behind components.
- **Noise:** Base64 or procedural grain textures applied over backgrounds to create physical tactility.
- **Overlay:** Values for scrims, modal backdrops, and image dimming.
- **Depth / Elevation:** Z-index aliases combined with shadow definitions.
- **Opacity:** A strict scale (e.g., 0%, 10%, 50%, 100%) to prevent arbitrary alpha values.
- **Blur:** Definitions for glassmorphism (e.g., ambient, surface, deep).
- **Radius:** The curvature scale (sharp, sm, md, lg, pill).
- **Timing:** Centralized animation durations (e.g., hover, click, scene-transition).
- **Spacing:** The layout rhythm.

---

## 4. Runtime Behavior

- **Loading:** The engine utilizes a blocking inline `<script>` injected directly into the document `<head>`. This script synchronously reads `localStorage` and `window.matchMedia`, applying the correct CSS variables to the `<html>` root before the browser paints the first frame. FOUC is mathematically impossible.
- **How Themes Change:** The engine mutates CSS variables directly on the `:root` element. It does not trigger React state updates.
- **Transitions:** When a theme changes, a temporary `.theme-transitioning` class is appended to the body, enabling a global CSS `transition` on background and text colors for 800ms.
- **Persistence:** User selections are saved to `localStorage` and synced across browser tabs via the `storage` event.
- **System Theme:** If the user selects "System", the engine attaches a `change` event listener to `(prefers-color-scheme: dark)` to seamlessly adapt if the user's OS shifts from day to night.
- **Reduced Motion:** If detected, the 800ms theme transition is forced to `0ms` (instant swap).
- **Reduced Transparency:** If detected, blur tokens are fallback to solid, opaque surface colors.
- **High Contrast:** Shadows and glows are disabled; border opacities are increased to 100%.

---

## 5. Public API (Abstract)

The engine exposes a clean, imperative API for the application to interact with.

- `initialize()`: Boots the engine, attaches media query listeners.
- `setTheme(themeId)`: Transitions the entire application (DOM + WebGL) to the requested theme.
- `getTheme()`: Returns the currently active theme ID.
- `getTokens()`: Returns the resolved, computed values of the current theme (vital for WebGL, which cannot read CSS classes directly).
- `setOverride(tokenId, value)`: Allows temporary, programmatic overriding of a specific token (e.g., the Scene Engine changing the primary color based on scroll depth).
- `clearOverrides()`: Restores the pristine theme state.
- `getAccessibilityState()`: Returns a snapshot of motion, contrast, and transparency preferences.

---

## 6. Event System

**Events Emitted (Broadcasted to Engine Registry):**
- `THEME:CHANGED`: Fired when a theme swap begins. Payload includes the new theme ID and transition duration.
- `THEME:TOKENS_UPDATED`: Fired continuously if tokens are being overridden programmatically.
- `A11Y:PREFERENCE_CHANGED`: Fired if the user changes OS-level accessibility settings mid-session.

**Events Listened To:**
- `SYSTEM:BOOT_COMPLETE`: The Theme Engine waits for this to enable transition animations (ensuring the initial load is instant, but subsequent changes are smooth).

---

## 7. Integration

The Theme Engine acts as the source of truth for all other visual engines:

- **Motion Engine:** Reads timing tokens to enforce the "Animation Timing Bible". Listens to `A11Y:PREFERENCE_CHANGED` to instantly kill GSAP timelines if reduced motion is toggled.
- **Cursor Engine:** Reads surface and accent tokens. When the cursor hovers over a dark surface, it automatically inverts or changes color to guarantee high contrast.
- **Scene Engine (WebGL):** WebGL cannot read CSS classes. The Scene Engine subscribes to `THEME:CHANGED`. When fired, it receives the new raw hex colors via `getTokens()` and uses GSAP to smoothly interpolate Three.js Material colors, Fog, and AmbientLight arrays.
- **Sound Engine:** A structural theme change (e.g., Light to Dark) triggers a specific, low-frequency UI sound to provide auditory confirmation of the atmospheric shift.

---

## 8. Performance

- **Zero React Re-renders:** The core principle. Changing themes mutates CSS variables via standard DOM APIs (`document.documentElement.style.setProperty`). React component state is never touched.
- **Avoiding Layout Shift:** Changing a theme only ever modifies composite-friendly properties (colors, opacities, shadows). Layout properties (width, padding, font-size) are strictly locked to prevent reflows.
- **GPU Considerations:** Blurs and Glows (box-shadow) are computationally expensive. The Theme Engine aggressively throttles or disables these tokens on low-tier devices or mobile browsers based on hardware concurrency checks.
- **Caching:** Computed token objects (for WebGL ingestion) are memoized.

---

## 9. Accessibility

Accessibility is not an afterthought; it dictates the theme logic.

- **WCAG Compliance:** Every generated theme palette undergoes mathematical contrast validation (minimum 4.5:1 for standard text) before compilation.
- **Screen Readers:** Theme toggles utilize `aria-pressed` and `aria-live` regions to announce atmospheric changes to visually impaired users.
- **OS Overrides:** If `prefers-reduced-transparency` is true, `--token-glass-bg` evaluates to a solid color. If `prefers-contrast` is true, `--token-glow-spread` evaluates to `0px`.

---

## 10. Future Expansion

Because the architecture relies on tokenized variables rather than hardcoded classes, expansion is trivial:

- **Holiday Themes:** Injecting a unique palette (e.g., subtle frost and deep reds for Winter) requires simply pushing a new JSON object to the registry.
- **Interactive Themes:** As the user scrolls through a specific case study, the Scene Engine can call `setOverride()` to smoothly transition the global theme to match the brand colors of that specific project.
- **AI-Generated Themes:** A prompt could output a 5-color palette. The Theme Engine mathematically generates the remaining 40 shades (surfaces, borders, glows) dynamically via HSL manipulation on the client.
- **Brand Skins:** For an Agency Mode, the entire site can white-label itself by swapping the root token dictionary.

---

## 11. Alternatives Considered

### Alternative A: Tailwind Dark Mode (`class="dark"`)
* **Concept:** Relying purely on Tailwind's `dark:` prefix on every component.
* **Tradeoffs:** 
  * *Pros:* Native, easy to build.
  * *Cons:* Limited strictly to a binary Light/Dark. Incredibly difficult to sync with Three.js (which requires raw hex values, not classes). **(Rejected)**

### Alternative B: CSS-in-JS (Styled Components / Emotion)
* **Concept:** Passing a Theme object via React Context and interpolating it into components.
* **Tradeoffs:**
  * *Pros:* Powerful programmatic control.
  * *Cons:* Ruins server-side rendering (Astro). High runtime payload. Causes catastrophic render-thrashing across the entire DOM tree when themes change. **(Rejected)**

### Alternative C: CSS Variable Architecture + Singleton Engine (Selected)
* **Concept:** A vanilla JS engine that manages CSS variables on the root element, acting as a bridge for WebGL.
* **Tradeoffs:**
  * *Pros:* Zero React re-renders. Instant loading. Infinite themes (not just dark/light). Perfect sync with WebGL via a getter API.
  * *Cons:* Requires disciplined adherence to variables; developers cannot hardcode hex values in Tailwind. **(Winner)**

---

## 12. UML Diagrams

### Architecture Diagram

```mermaid
classDiagram
    class ThemeEngine {
        -String currentTheme
        -Object activeTokens
        -Object overrides
        +initialize()
        +setTheme(themeId)
        +getTokens()
        +setOverride(tokenId, value)
        -applyCSSVariables()
        -syncA11yPreferences()
    }

    class TokenDictionary {
        +Colors
        +Typography
        +Spacing
        +Motion
    }

    class A11yObserver {
        +prefersReducedMotion
        +prefersContrast
        +prefersReducedTransparency
    }

    class EventBus {
        +emit()
    }

    ThemeEngine *-- TokenDictionary : Consumes
    ThemeEngine *-- A11yObserver : Listens to
    ThemeEngine ..> EventBus : Broadcasts THEME:CHANGED
```

### Lifecycle Diagram

```mermaid
sequenceDiagram
    participant Browser
    participant Injector as Head Script (Inline)
    participant ThemeEngine
    participant DOM as document.documentElement
    participant SceneEngine as WebGL (Three.js)

    Browser->>Injector: Parse HTML
    Injector->>Browser: Read localStorage
    Injector->>Browser: Read matchMedia
    Injector->>DOM: Inject initial CSS Variables (Prevents FOUC)
    
    Note over Browser, DOM: Page Paint (Instant)
    
    Browser->>ThemeEngine: JavaScript Hydration
    ThemeEngine->>DOM: Attach A11y listeners
    
    Note over ThemeEngine: User clicks "Dark Mode"
    
    ThemeEngine->>DOM: Update CSS Variables
    ThemeEngine->>EventBus: Emit THEME:CHANGED (payload: new tokens)
    EventBus->>SceneEngine: Receive tokens
    SceneEngine->>SceneEngine: GSAP.to(material.color, newHex)
```

### Integration Diagram

```mermaid
flowchart TD
    OS[Operating System Preferences] --> |matchMedia| TE(Theme Engine)
    Local[localStorage] --> TE
    
    TE --> |Updates| CSS[CSS :root Variables]
    CSS --> |Paints| DOM[React / HTML UI]
    
    TE --> |THEME:CHANGED Event| SE[Scene Engine]
    SE --> |Lerps Uniforms| WebGL[Three.js Canvas]
    
    TE --> |A11Y:PREFERENCE_CHANGED| ME[Motion Engine]
    ME --> |Short-circuits duration to 0ms| DOM
    ME --> |Short-circuits camera path to 0ms| WebGL

---

## 13. Implementation Details & Refinements (Sprint 013 & Sprint 013.1)

The production-grade runtime for the Theme Engine is fully realized in `packages/theme-engine/src/` with a framework-agnostic design matching the RFC goals:

### Architectural Components
- **Core Orchestrator (`ThemeEngine`)**: First-class service registered with the platform Kernel, aligning with full lifecycle states (`IDLE`, `INITIALIZING`, `READY`, `STARTING`, `RUNNING`, `STOPPED`, `DESTROYED`). It serves as the centralized visual system authority.
- **Runtime Coordinator (`ThemeRuntime`)**: Core orchestrator responsible for managing active theme states, caching, and coordinating with sub-systems without direct browser global coupling.
- **Theme Registry (`ThemeRegistry`)**: Dynamic, in-memory repository for storing and managing themes. It utilizes the unified validator to ensure strict token schema compliance before registration.
- **Generic Theme Loader (`ThemeLoader`)**: A completely generic theme loader with absolutely no hardcoded theme definitions or names. It loads themes purely from injected configurations, records, or files, facilitating ultimate flexibility and testability.
- **Default Themes (`DefaultThemes`)**: Centralized production definitions of `YSA Slate Light` and `YSA Obsidian Cinema`, injected safely during boot.
- **Tokens Resolution (`tokens/`)**: Houses the recursive `TokenResolver`, semantic token definitions (`SemanticTokens`), and `TokenValidator` (which implements `IThemeValidator`).
- **Unified Adapter Isolation (`adapters/`)**: 
  - `DOMThemeAdapter`: The sole system gatekeeper executing direct document, head, element, meta, and stylesheet operations.
  - `BrowserThemeAdapter`: Implements `IThemeAdapter`, acting as a unified bridge that couples `DOMThemeAdapter` operations and `MediaQueryAdapter` media query detection.
  - *No direct browser or DOM coupling exists outside of these adapters*, ensuring the core runtime remains completely runnable and testable in headless server environments.

### Event Integration Schema
The `ThemeRuntime` broadcasts key lifecycle events over the injected `IEventBusAdapter` without assuming a specific event library implementation:
- `theme.loaded`: Fired when a theme is registered or loaded by the engine.
- `theme.changed`: Fired upon successful theme switches, passing the active theme ID and resolved theme ID.
- `theme.failed`: Fired during load or application errors, triggering safe fallback mechanisms.
- `theme.restored`: Fired upon successful restoration of user preferences on boot.

### State Synchronization
Maintains synchronization with the `IStateEngineAdapter` without owning global application state:
- Sets `theme.current` and `theme.resolved` on change.
- Synchronizes OS preferences like `accessibility.reducedMotion` and `accessibility.highContrast` upon initialization and changes.

### Comprehensive Telemetry & Diagnostics
The refined `ThemeDiagnostics` collects real-time statistics including:
- **Current Theme**: The active theme ID.
- **Available Themes**: Snapshot list of registered theme IDs.
- **Cache Statistics**: Real-time hit/miss counts and cache size tracking.
- **DOM Update Count**: Total number of direct DOM writes conducted by the `DOMThemeAdapter`.
- **Adapter Status**: Identifies current environment (e.g., `'browser'` or `'headless'`).
- **Boot Time**: Elapsed latency in milliseconds for engine initialization.


```
