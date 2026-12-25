# RFC-013: Design System Foundation

> **Implementation note (2026-12-23):** "Fully integrated … replacing Tailwind" overstated the state of the repository: there was no Tailwind to replace, and the design system is implemented as TypeScript tokens → generated CSS custom properties ([ADR-0004](./adr/0004-css-design-token-pipeline.md)) consumed by plain CSS and a focused set of primitives in `@ysa/ui` (`Icon`, `Container`, `Section`, `Eyebrow`, `Heading`, `Text`, `Badge`, `Divider`, `VisuallyHidden`, `Logo`, `Button`, `ButtonLink`, `ThemeToggle`, `LanguageSwitch`, `CursorTarget`). Not implemented: `TokenResolver`, `useMotionTokens`, and the larger catalogue (Grid, Stack, Surface, IconButton, Progress, Spinner, Modal, Toast, Popover, Tooltip, Reveal, MotionContainer, density). Components are flat files rather than atomic-design folders. See [`IMPLEMENTATION_STATUS.md`](./IMPLEMENTATION_STATUS.md).

## 1. Overview
The UI package provides a reusable, accessible, and theme-aware foundation of React components for YSA STUDIO. 
It has been fully integrated into the runtime environments, replacing hardcoded Tailwind references with deep dynamic design tokens.

## 2. Core Requirements
- **Theme Runtime:** Components use a `TokenResolver` to consume CSS variables for colors, typography, spacing, radius, shadows, borders, motion, zIndex, opacity, and breakpoints.
- **Motion Runtime:** Animations, hover transitions, and entrance effects are controlled via the `useMotionTokens` hooks. No hardcoded keyframes.
- **Cursor Runtime:** Specialized cursor behaviors are integrated via `CursorTarget`. All interactive components automatically register pointer metadata.
- **State Engine:** Complex components (Modal, Toast, Popover, Tooltip) support both **controlled** and **uncontrolled** APIs.
- **Accessibility:** Components implement correct ARIA attributes, focus management, escape handling, and keyboard navigation.
- **Performance:** Expensive renders are memoized. Unnecessary allocations within the render loop have been removed. 

## 3. Architecture
The package is divided into standard Atomic Design categories:
- `/layout`: Structural wrappers (Container, Section, Grid, Stack, Surface).
- `/display`: Visual non-interactive elements (Heading, Text, Badge, Chip, Divider).
- `/branding`: Logos and brand marks.
- `/controls`: Interactive inputs (Button, IconButton, Link, Progress, Spinner).
- `/feedback`: Overlays and status indicators (Modal, Toast, Tooltip, Popover).
- `/motion`: Animation primitives (Reveal, MotionContainer, CursorTarget).
- `/tokens`: Full design token taxonomy and resolver.

## 4. Integration
Components do not use raw Tailwind colors. They use tokens derived from the active theme via `var(--token)`.
Interactive elements use the Cursor Engine to present rich feedback to the user without hardcoding states into DOM logic.
