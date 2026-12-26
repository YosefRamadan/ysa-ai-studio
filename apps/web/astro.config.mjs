// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Keep in sync with packages/content/data/settings.json (editable in Pages CMS).
const site = process.env.PUBLIC_SITE_URL?.trim() || 'https://ysa.ai.studio';

// https://astro.build/config
export default defineConfig({
  site,
  output: 'static',
  integrations: [react()],
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'ar'],
    routing: {
      prefixDefaultLocale: false,
      redirectToDefaultLocale: false,
    },
  },
  build: {
    inlineStylesheets: 'auto',
  },
  vite: {
    // Read the shared .env at the repository root.
    envDir: '../../',
    build: {
      target: 'es2022',
    },
  },
});
