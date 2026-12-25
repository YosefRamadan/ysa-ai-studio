/**
 * Generates apps/web/src/styles/tokens.generated.css from the single source of
 * truth in packages/theme-engine/src/tokens/.
 *
 * Run with: npm run tokens:css
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderThemeCss } from '../packages/theme-engine/src/tokens/css';
import { BRAND_ASSETS } from '../packages/design-engine/src/brand/BrandAssets';
import { BRAND_COLORS } from '../packages/design-engine/src/brand/BrandAssets';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cssTarget = resolve(root, 'apps/web/src/styles/tokens.generated.css');
const iconTarget = resolve(root, 'apps/web/public/icons/icon.svg');
const manifestTarget = resolve(root, 'apps/web/public/site.webmanifest');

function write(target: string, content: string): void {
  mkdirSync(dirname(target), { recursive: true });
  let previous: string | null = null;
  try {
    previous = readFileSync(target, 'utf8');
  } catch {
    previous = null;
  }
  if (previous === content) {
    console.log(`unchanged ${target.slice(root.length + 1)}`);
    return;
  }
  writeFileSync(target, content, 'utf8');
  console.log(`generated ${target.slice(root.length + 1)}`);
}

write(cssTarget, renderThemeCss());

// Favicon: standalone icon on the brand obsidian tile.
const favicon = BRAND_ASSETS.icon.replace(
  '<svg xmlns="http://www.w3.org/2000/svg"',
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"',
);
write(iconTarget, `${favicon}\n`);

write(
  manifestTarget,
  `${JSON.stringify(
    {
      name: 'YSA STUDIO',
      short_name: 'YSA',
      description:
        'YSA STUDIO engineers fast, accessible, cinematic web experiences where design, motion and code operate as one system.',
      start_url: '/',
      display: 'standalone',
      background_color: BRAND_COLORS.obsidian,
      theme_color: BRAND_COLORS.obsidian,
      icons: [{ src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
    },
    null,
    2,
  )}\n`,
);
