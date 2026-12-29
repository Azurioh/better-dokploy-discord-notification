# Contributing to Relais

Use Node.js 26 or newer and the pnpm version pinned in `package.json`. Install dependencies with `pnpm install --frozen-lockfile`, set up a local `.env` as described in the README, and start the local server with `pnpm dev`.

Run these checks before opening a pull request.

```sh
pnpm lint
pnpm build
pnpm typecheck
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
shellcheck scripts/smoke-test-image.sh
```

The build generates the route tree required by the type check. Use `pnpm format` to apply formatting, and `pnpm start` to serve the build locally. Browser tests build and run the production server with isolated temporary SQLite files and test credentials at desktop and phone widths.

Run `pnpm screenshots` to refresh the three README screenshots from fictional data. Keep each PNG under 300 KB. CI builds and smoke-tests the container without publishing it.

Generate schema migrations with `pnpm exec drizzle-kit generate --name schema-update` and review the generated SQL. The server applies pending migrations at startup.

File routes live in `src/routes` and shared UI lives in `src/shared`. Place feature code in `src/features/<feature>`, with dependencies pointing inward from presentation and infrastructure to application and domain. Features share code through `src/shared`. Protect server functions with `requireSession`, and return typed errors with browser-safe context.

Use spacing tokens for margins, padding, and gaps. The scale in pixels is 0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, and 144. Use utilities such as `p-f13` and `gap-f8`, or reference the corresponding `--spacing-f*` tokens in CSS. The architecture and spacing tests enforce these rules.

Use English Conventional Commits of the form `<type>: <description>` and keep each commit focused. Explain what changed, why it changed, and how you verified it in the pull request. Update the relevant docs and changelog when behavior changes.
