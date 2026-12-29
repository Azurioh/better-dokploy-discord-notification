# Contributing to Relais

Use Node.js 26 or newer and the pnpm version pinned in `package.json`. Install dependencies with `pnpm install --frozen-lockfile` and start the local server with `pnpm dev`.

Run these checks before opening a pull request.

```sh
pnpm lint
pnpm build
pnpm typecheck
pnpm test
```

The build generates the route tree required by the type check. Use `pnpm format` to apply formatting, and `pnpm start` to serve the build locally.

File routes live in `src/routes` and shared UI lives in `src/shared`. Place feature code in `src/features/<feature>`, with dependencies pointing inward from presentation and infrastructure to application and domain. Features share code through `src/shared`.

Use spacing tokens for margins, padding, and gaps. The scale in pixels is 0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, and 144. Use utilities such as `p-f13` and `gap-f8`, or reference the corresponding `--spacing-f*` tokens in CSS. The architecture and spacing tests enforce these rules.

Use English Conventional Commits of the form `<type>: <description>` and keep each commit focused. Explain what changed, why it changed, and how you verified it in the pull request. Update the relevant docs and changelog when behavior changes.
