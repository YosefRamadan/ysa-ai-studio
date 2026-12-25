# RFC-015: Intelligent Navigation System

> **Implementation note (2026-12-23):** Implemented in `NavIsland` + static header markup: glass-on-scroll header that hides on scroll down and returns on scroll up, reading-progress bar, section scroll-spy, smooth anchor navigation, theme toggle, real locale switch link, and an accessible mobile drawer (focus trap, Escape, body scroll lock, focus restoration, auto-close above the breakpoint). Deltas: state lives in the `@ysa/state-engine` navigation/ui stores instead of Zustand; one rAF-throttled scroll/resize tracker feeds direction, progress and active section instead of `IntersectionObserver`; no separate diagnostics panel or `nav.*` event catalogue; the drawer is conditionally rendered without an exit animation. All navigation works without JavaScript via plain anchor links. See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md).

## 1. Overview
The Intelligent Navigation System provides the global Experience Layer for the YSA STUDIO platform. It serves as a persistent, stateful module integrated with the underlying Runtime Engines to provide high-performance, accessible, and responsive navigation.

## 2. Goals
- **Runtime Integration**: Connect tightly with State Runtime, Theme Runtime, Motion Runtime, Cursor Runtime, and Event Runtime.
- **Scroll Intelligence**: Detect scroll direction, compute scroll progress, and determine the active section via an optimized `IntersectionObserver` scroll spy.
- **Dynamic Presentation**: Become transparent at the top, apply glass effects after scrolling, hide on downward scroll, and reveal on upward scroll to maximize viewport real estate.
- **Accessibility**: Provide robust keyboard navigation, focus trapping, Escape key handling, ARIA attributes, and Reduced Motion support.

## 3. Architecture
- **State Management**: Uses Zustand (`useNavigationState`) to track `isOpen`, `isScrolled`, `scrollDirection`, `scrollProgress`, and `activeSection`.
- **Controllers**: Logic is separated into hooks (`useNavigationController` for scroll tracking and `useNavigationScrollSpy` for section detection) avoiding unnecessary re-renders in visual components.
- **Component Hierarchy**: `Navigation` wraps `NavigationBar`, `NavigationDrawer`, and `NavigationDiagnostics`.
- **Eventing**: Emits `nav.open`, `nav.close`, `nav.scroll`, `nav.section.changed`, and `nav.logo.clicked` events via the Kernel EventBus.
- **Visuals**: Employs `useMotionTokens` for all transitions and `CursorTarget` on interactive elements.
