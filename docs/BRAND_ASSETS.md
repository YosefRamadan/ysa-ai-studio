# YSA STUDIO — Official Brand Assets Documentation (SSOT)

This document serves as the **Single Source of Truth (SSOT)** for the YSA STUDIO brand assets, geometric construction guidelines, and theme integration patterns.

---

## 1. Brand Colors & Design Tokens

To prevent eye strain and maintain a cinematic, high-contrast, premium experience, the visual identity strictly forbids pure white (`#FFFFFF`) and pure black (`#000000`).

| Name | Hex Token | Visual Role |
| :--- | :--- | :--- |
| **Soft White** | `#F5F5F7` | Typography headings, primary logo fill, brand highlight lines. |
| **Graphite** | `#1A1A1D` | Dividers, subtle borders, inactive switcher backgrounds. |
| **Obsidian** | `#0C0C0E` | Deep background cards, solid container shapes, dark overlays. |
| **Electric Violet** | `#7C5CFF` | Dynamic interactions, active visual highlights, signature accents. |

---

## 2. Geometric Logo Construction System

The brand symbol is mathematically defined inside a strict **100x100 relative grid canvas** using exactly four perfect polygons. It has a calculated dynamic angle of **~31 degrees** with a gap ratio of **0.6**.

### SVG Polygon Coordinates

```xml
<!-- Bounding Canvas: viewBox="0 0 100 100" -->

<!-- 1. The Pillar (Vertical Line) -->
<polygon points="10,11 25,20 25,90 10,99" />

<!-- 2. The Diagonal Top Slice -->
<polygon points="30,12 45,3 45,18 30,27" />

<!-- 3. The Diagonal Middle Slice -->
<polygon points="30,42 65,21 65,36 30,57" />

<!-- 4. The Diagonal Bottom Slice -->
<polygon points="30,72 85,39 85,54 30,87" />
```

---

## 3. Brand Module Integration API

A centralized, pure TypeScript brand asset module is implemented at `/packages/design-engine/src/brand/` to provide single-source exports for web apps, themes, and dynamic renderers.

### Importing Assets and Configuration

```typescript
import { 
  BRAND_COLORS, 
  BRAND_GEOMETRY, 
  BRAND_ASSETS, 
  BrandRegistry,
  BRAND_MANIFEST,
  BRAND_METADATA,
  BrandService 
} from "@ysa/design-engine";
```

### Framework Agnosticism & App Component Integration

The Design Engine remains strictly framework-agnostic. It contains no React, no JSX/TSX, and no DOM-dependent code. 

To use these brand assets inside a React-based application (such as Astro or Next.js), create a wrapper component inside your application package (`/src/components/hero/Logo.tsx`):

```tsx
import React from 'react';
import { BRAND_ASSETS } from '@ysa/design-engine';

export const Logo: React.FC<{ variant?: string; className?: string }> = ({ variant = 'primary', className = '' }) => {
  const getAsset = () => {
    switch (variant) {
      case 'horizontal': return BRAND_ASSETS.logoHorizontal;
      case 'icon': return BRAND_ASSETS.icon;
      case 'monochrome': return BRAND_ASSETS.logoMonochrome;
      case 'inverse': return BRAND_ASSETS.logoInverse;
      default: return BRAND_ASSETS.logoPrimary;
    }
  };

  return (
    <div 
      className={`ysa-brand-logo ${className}`}
      dangerouslySetInnerHTML={{ __html: getAsset() }}
    />
  );
};
```

---

## 4. Theme Engine Integration & BrandRegistry

The `BrandRegistry` maintains a dynamic lookup map of active assets. The Theme Engine queries this registry to resolve the correct vector variant based on active contrast, accessibility, and background criteria.

```typescript
import { brandRegistryInstance } from '@ysa/design-engine';

// Resolve appropriate logo based on theme/accessibility context:
const activeLogoSvg = brandRegistryInstance.resolveLogoForTheme('light', false);
```

---

## 5. Architectural Modules

The Brand module exports four dedicated architectural parts:

1. **`BrandAssets.ts`**: Holds optimized vector markup (SVGs) for `icon`, `logoPrimary`, `logoSecondary`, `logoHorizontal`, `logoVertical`, `wordmark`, `logoMonochrome`, and `logoInverse`.
2. **`BrandRegistry.ts`**: Exposes the `BrandRegistry` class to dynamically map, register, and resolve brand asset variants across system states.
3. **`BrandManifest.ts`**: Contains official PWA and site-wide metadata definitions conforming to Web App Manifest specifications.
4. **`BrandMetadata.ts`**: Declares high-level design specifications, version control, and core guidelines (DOs and DONTs).

---

## 6. Boot Sequence Motion Frames

The motion design mimics the manual construction steps of a technical draftsman:

1. **Vertical Line (Pillar)**: Appears at `T=0.2s` with smooth vertical entering deceleration.
2. **Diagonal Slice (Bottom)**: Appears at `T=0.6s` sliding upwards along the 31° vector.
3. **Second Layer (Middle)**: Appears at `T=1.0s` continuing the construction line.
4. **Final Structure (Top)**: Appears at `T=1.4s` snapping the top bounds.
5. **Wordmark**: Smoothly fades up in place at `T=1.8s` with `power2.out` ease once the structure stabilizes.

### 6.1 Implementation — studio ident on the boot overlay (2026-12-24)

The 1.8 s sequence above is the design reference; the live overlay uses the same steps on a compressed timeline that fits the 1.4 s minimum boot window (`MIN_BOOT_MS`, `apps/web/src/experience/bootstrap.ts`). All motion is CSS-only (`apps/web/src/styles/global.css`, `.boot*`), uses `both` fill mode so the settled frame equals the finished ident, and animates only `transform`, `opacity` and `filter`:

| Element | Start | Token duration | Notes |
| --- | --- | --- | --- |
| Halo + guide axes | 0 ms / 40–60 ms | 1100–1300 ms | Soft accent halo and drafting axes; axes only frame the symbol, they are hidden under reduced motion |
| Pillar | 80 ms | `--ysa-duration-reveal` | Enters vertically, drops/settles from −18 px |
| Diagonal bottom | 190 ms | `--ysa-duration-reveal` | Slides up along the 31° vector |
| Accent diagonal (middle) | 300 ms | `--ysa-duration-reveal` | Accent fill with a local glow |
| Diagonal top | 410 ms | `--ysa-duration-reveal` | Closes the top bound |
| Wordmark `YSA` | 540 ms | `--ysa-duration-reveal` | Sans 700; `STUDIO` is split from `content.boot.label` and sits at 640 ms (mono, wide tracking, `padding-inline-start` compensation) |
| Caption | 780 ms | `--ysa-duration-reveal` | From `content.boot.caption` |
| Progress rail | 360 ms | `--ysa-duration-reveal` | Real kernel progress (`--ysa-boot-progress`), centered under the caption |
| Footer eyebrow | 900 ms | `--ysa-duration-reveal` | Quiet location/eyebrow line |

- The four `BRAND_GEOMETRY` polygons are rendered in brand-document order (pillar → diagonal bottom → accent middle → diagonal top), LTR and unmirrored in Arabic; the surrounding copy is centered and the progress fill mirrors in RTL.
- **Exit:** `data-boot="leaving"` fades the overlay over `--ysa-duration-reveal` (600 ms) with `--ysa-duration-card` inner opacity drift and a slight `scale(1.035)` push while `BOOT_EVENTS.leaving` starts the hero intro. Only the overlay's own opacity `transitionend` ends the exit, so faster child transitions cannot cut the fade short.
- **Reduced motion:** the inline head guard skips arming the overlay and the `.boot` reduced-motion rules reset every animation and delay to the settled frame; the overlay is never shown.
- **Error / timeout:** the same ident stays on screen (footer eyebrow hidden, error card revealed) with a localized error title, kernel diagnostics from the status line and a Continue button. No-JS keeps the overlay hidden via pure CSS (`html:not([data-boot])`), and the 5 s inline timeout clears `data-boot` if modules never arrive.
- **Hero handoff:** the canvas fades in over the static CSS fallback once `HeroSceneCanvas` reports a registered scene (`data-scene-ready="true"`, two rAFs after registration, `--ysa-duration-scene`), so the ident leaves onto a rendered hero rather than an empty stage.
