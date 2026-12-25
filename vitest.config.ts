import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const pkg = (name: string): string =>
  fileURLToPath(new URL(`./packages/${name}/src/index.ts`, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@ysa/platform': pkg('platform'),
      '@ysa/event-engine': pkg('event-engine'),
      '@ysa/kernel': pkg('kernel'),
      '@ysa/state-engine': pkg('state-engine'),
      '@ysa/theme-engine': pkg('theme-engine'),
      '@ysa/design-engine': pkg('design-engine'),
      '@ysa/motion-engine': pkg('motion-engine'),
      '@ysa/interaction-engine': pkg('interaction-engine'),
      '@ysa/cursor-engine': pkg('cursor-engine'),
      '@ysa/scene-engine': pkg('scene-engine'),
      '@ysa/content': pkg('content'),
      '@ysa/react-integration': pkg('react-integration'),
      '@ysa/ui': pkg('ui'),
    },
  },
  test: {
    include: [
      'packages/*/src/**/*.test.{ts,tsx}',
      'apps/web/src/**/*.test.{ts,tsx}',
      'tests/**/*.test.ts',
    ],
    environment: 'node',
    restoreMocks: true,
  },
});
