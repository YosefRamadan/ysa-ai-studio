// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestPlatform } from '@ysa/platform';
import { BRAND_GEOMETRY } from '@ysa/design-engine';
import { RuntimeProvider, bootAppRuntime } from '@ysa/react-integration';
import type { AppRuntime } from '@ysa/react-integration';
import {
  Badge,
  Button,
  ButtonLink,
  Container,
  CursorTarget,
  Divider,
  Eyebrow,
  Heading,
  Icon,
  LanguageSwitch,
  Logo,
  Section,
  Text,
  ThemeToggle,
  VisuallyHidden,
  cx,
} from './index';

const runtimes: AppRuntime[] = [];

afterEach(async () => {
  cleanup();
  for (const runtime of runtimes.splice(0)) await runtime.kernel.shutdown();
});

describe('cx', () => {
  it('joins truthy class names', () => {
    expect(cx('a', false, undefined, 'b', null)).toBe('a b');
    expect(cx()).toBe('');
  });
});

describe('layout primitives', () => {
  it('renders Container sizes', () => {
    const { container, rerender } = render(<Container>content</Container>);
    expect(container.firstElementChild?.className).toBe('ysa-container');
    rerender(<Container size="narrow">content</Container>);
    expect(container.firstElementChild?.className).toBe('ysa-container ysa-container--narrow');
  });

  it('renders Section with id, aria-labelledby and tone', () => {
    const { container } = render(
      <Section id="work" labelledBy="work-title" tone="raised">
        body
      </Section>,
    );
    const section = container.querySelector('section');
    expect(section?.id).toBe('work');
    expect(section?.getAttribute('aria-labelledby')).toBe('work-title');
    expect(section?.className).toBe('ysa-section ysa-section--raised');
  });
});

describe('typography', () => {
  it('decouples heading level from visual size', () => {
    render(
      <Heading level={2} size="h1" id="title">
        Title
      </Heading>,
    );
    const heading = screen.getByRole('heading', { level: 2, name: 'Title' });
    expect(heading.className).toBe('ysa-heading ysa-heading--h1 ysa-heading--balance');
  });

  it('defaults heading sizes by level', () => {
    const { container } = render(
      <>
        <Heading level={1}>One</Heading>
        <Heading level={3}>Three</Heading>
        <Heading level={4}>Four</Heading>
      </>,
    );
    expect(container.querySelector('h1')?.className).toContain('ysa-heading--h1');
    expect(container.querySelector('h3')?.className).toContain('ysa-heading--h3');
    expect(container.querySelector('h4')?.className).toContain('ysa-heading--h4');
  });

  it('renders text variants, muted state and custom element', () => {
    const { container } = render(
      <>
        <Text variant="lead">Lead</Text>
        <Text variant="small" muted>
          Small
        </Text>
        <Text as="blockquote" variant="body">
          Quote
        </Text>
      </>,
    );
    expect(container.querySelector('.ysa-text--lead')?.textContent).toBe('Lead');
    expect(container.querySelector('.ysa-text--small.ysa-text--muted')?.textContent).toBe('Small');
    const quote = container.querySelector('blockquote');
    expect(quote?.className).toBe('ysa-text ysa-text--body');
  });

  it('renders Eyebrow, Badge, Divider and VisuallyHidden', () => {
    const { container } = render(
      <>
        <Eyebrow>01 — Studio</Eyebrow>
        <Badge tone="live" dot>
          Live
        </Badge>
        <Divider tone="accent" />
        <VisuallyHidden>Only for screen readers</VisuallyHidden>
      </>,
    );
    expect(container.querySelector('.ysa-eyebrow__text')?.textContent).toBe('01 — Studio');
    const badge = container.querySelector('.ysa-badge');
    expect(badge?.className).toBe('ysa-badge ysa-badge--live');
    expect(badge?.querySelector('.ysa-badge__dot')).not.toBeNull();
    expect(container.querySelector('hr.ysa-divider--accent')).not.toBeNull();
    expect(screen.getByText('Only for screen readers').className).toContain('ysa-visually-hidden');
  });
});

describe('Icon', () => {
  it('renders decorative SVGs from the fixed set', () => {
    const { container } = render(
      <>
        <Icon name="arrow-up-right" />
        <Icon name="sun" size={20} />
        <Icon name="globe" />
      </>,
    );
    const icons = container.querySelectorAll('svg.ysa-icon');
    expect(icons).toHaveLength(3);
    for (const icon of icons) {
      expect(icon.getAttribute('aria-hidden')).toBe('true');
      expect(icon.getAttribute('focusable')).toBe('false');
    }
    expect(icons[0]?.getAttribute('width')).toBe('1em');
    expect(icons[1]?.getAttribute('width')).toBe('20');
    expect(icons[1]?.querySelector('circle')).not.toBeNull();
    expect(icons[1]?.querySelectorAll('path')).toHaveLength(1);
  });
});

describe('Logo', () => {
  it('renders the four brand polygons from the design engine SSOT', () => {
    const { container } = render(<Logo href="/" />);
    const link = screen.getByRole('link', { name: 'YSA STUDIO — home' });
    expect(link.getAttribute('href')).toBe('/');
    const polygons = container.querySelectorAll('polygon');
    expect(polygons).toHaveLength(4);
    const accent = container.querySelector('.ysa-logo__polygon--accent');
    expect(accent?.getAttribute('points')).toBe(
      BRAND_GEOMETRY.polygons.find((polygon) => polygon.id === 'diagonal-middle')?.points,
    );
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe(BRAND_GEOMETRY.viewBox);
    expect(screen.getByText(/STUDIO/)).toBeTruthy();
  });

  it('renders a static mark without href and can hide the wordmark', () => {
    const { container } = render(<Logo showWordmark={false} label="YSA" />);
    expect(container.querySelector('a')).toBeNull();
    expect(container.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('YSA');
    expect(container.querySelector('.ysa-logo__word')).toBeNull();
    expect(container.querySelectorAll('polygon')).toHaveLength(4);
  });
});

describe('Button and ButtonLink', () => {
  it('renders anchors and buttons with token variants', () => {
    const onClick = vi.fn();
    const { container } = render(
      <>
        <ButtonLink href="#work" variant="secondary" size="lg">
          View work
        </ButtonLink>
        <Button variant="ghost" onClick={onClick}>
          Copy
        </Button>
      </>,
    );
    const link = screen.getByRole('link', { name: 'View work' });
    expect(link.getAttribute('href')).toBe('#work');
    expect(link.className).toBe('ysa-button ysa-button--secondary ysa-button--lg');
    const button = screen.getByRole('button', { name: 'Copy' });
    expect(button.getAttribute('type')).toBe('button');
    expect(button.className).toBe('ysa-button ysa-button--ghost ysa-button--md');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('.ysa-button__label')).toHaveLength(2);
  });

  it('renders on the server without a runtime and stays usable', () => {
    const html = renderToString(
      <ButtonLink href="#contact" magnetic={false}>
        Start
      </ButtonLink>,
    );
    expect(html).toContain('href="#contact"');
    expect(html).toContain('ysa-button--primary');
    const html2 = renderToString(<Button>Go</Button>);
    expect(html2).toContain('type="button"');
  });
});

describe('ThemeToggle', () => {
  const labels = {
    groupLabel: 'Color theme',
    toLight: 'Switch to light theme',
    toDark: 'Switch to dark theme',
  };

  it('renders both labels, icons and a tooltip on the server', () => {
    const html = renderToString(<ThemeToggle labels={labels} />);
    expect(html).toContain('Switch to light theme');
    expect(html).toContain('Switch to dark theme');
    expect(html).toContain('ysa-theme-toggle__icon--sun');
    expect(html).toContain('ysa-theme-toggle__icon--moon');
    expect(html).toContain('title="Color theme"');
    expect(html).toContain('data-ready="false"');
  });

  it('toggles the theme engine once the runtime is available', async () => {
    const harness = createTestPlatform();
    const { runtime } = await bootAppRuntime({ platform: harness.platform });
    runtimes.push(runtime);

    const { container, rerender } = render(<ThemeToggle labels={labels} />);
    const button = container.querySelector<HTMLButtonElement>('.ysa-theme-toggle');
    expect(button).not.toBeNull();
    // Without a runtime the click is a safe no-op.
    fireEvent.click(button as HTMLButtonElement);
    expect(harness.dom.attributes.get('data-theme')).toBe('obsidian');

    rerender(
      <RuntimeProvider runtime={runtime}>
        <ThemeToggle labels={labels} />
      </RuntimeProvider>,
    );
    expect(container.querySelector('.ysa-theme-toggle')?.getAttribute('data-ready')).toBe('true');

    await act(async () => {
      fireEvent.click(container.querySelector('.ysa-theme-toggle') as HTMLButtonElement);
    });
    expect(harness.dom.attributes.get('data-theme')).toBe('slate');
    expect(runtime.stores.ui.getState().theme).toBe('slate');

    await act(async () => {
      fireEvent.click(container.querySelector('.ysa-theme-toggle') as HTMLButtonElement);
    });
    expect(harness.dom.attributes.get('data-theme')).toBe('obsidian');
  });
});

describe('LanguageSwitch', () => {
  it('renders a plain anchor with language metadata', () => {
    render(
      <LanguageSwitch href="/ar/" lang="ar" label="Switch to the Arabic version">
        العربية
      </LanguageSwitch>,
    );
    const link = screen.getByRole('link', { name: 'Switch to the Arabic version' });
    expect(link.getAttribute('href')).toBe('/ar/');
    expect(link.getAttribute('hreflang')).toBe('ar');
    expect(link.getAttribute('lang')).toBe('ar');
    expect(link.textContent).toContain('العربية');
    expect(link.querySelector('.ysa-lang-switch__label')?.getAttribute('lang')).toBe('ar');
  });
});

describe('CursorTarget', () => {
  it('registers a magnetic target when hydrated inside a runtime', async () => {
    const harness = createTestPlatform();
    const { runtime } = await bootAppRuntime({ platform: harness.platform });
    runtimes.push(runtime);
    const { container, unmount } = render(
      <RuntimeProvider runtime={runtime}>
        <CursorTarget targetId="ui-cursor-target" radius={20}>
          <span>Target</span>
        </CursorTarget>
      </RuntimeProvider>,
    );
    expect(container.querySelector('.ysa-cursor-target')?.textContent).toBe('Target');
    expect(runtime.engines.cursor?.diagnostics().magneticTargets).toBe(1);
    unmount();
    expect(runtime.engines.cursor?.diagnostics().magneticTargets).toBe(0);
  });
});
