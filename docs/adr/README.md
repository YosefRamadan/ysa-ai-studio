# Architectural Decision Records (ADR)

Short, dated records of decisions that shape the codebase. Each record states the context, the decision, the consequences, and the alternatives that were considered and rejected.

| ADR                                                   | Decision                                                         | Status   |
| ----------------------------------------------------- | ---------------------------------------------------------------- | -------- |
| [0001](./0001-explicit-dependency-injection.md)       | Explicit dependency injection through a single composition root  | Accepted |
| [0002](./0002-static-shell-react-islands-lazy-runtime.md) | Static Astro shell, selective React islands, one lazy runtime | Accepted |
| [0003](./0003-raw-webgl2-hero.md)                     | Raw WebGL2 for the hero scene instead of three.js                | Accepted |
| [0004](./0004-css-design-token-pipeline.md)           | TypeScript tokens → generated CSS custom properties              | Accepted |
| [0005](./0005-local-single-user-admin.md)             | Local single-user admin for adding projects to the static site   | Superseded by ADR-0009 |
| [0006](./0006-automated-browser-smoke-suite.md)       | Automated browser smoke suite (Playwright + installed Chrome) and CI workflow | Accepted; superseded in part by ADR-0009 |
| [0007](./0007-light-and-dark-screenshots.md)          | Light and dark screenshots per platform for admin-added projects (`projects.json` v2) | Superseded in part by ADR-0009 |
| [0008](./0008-project-website-link.md)                | Optional project website link in the admin and on public project cards (`projects.json` v3) | Superseded in part by ADR-0009 |
| [0009](./0009-pages-cms-and-launch-content.md)        | Hosted admin (Pages CMS), unified launch content model and GitHub Pages deployment | Accepted |

For what is actually implemented today (and what is deliberately deferred), see [`../IMPLEMENTATION_STATUS.md`](../IMPLEMENTATION_STATUS.md).
