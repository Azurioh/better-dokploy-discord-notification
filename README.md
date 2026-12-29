# Relais

Relais is a self-hosted project for relaying Dokploy notifications to Discord. Its goal is to let you control where Dokploy notifications appear in Discord.

Relais is in development, not usable yet. The current build serves a French landing page and a health endpoint at `GET /api/health`.

## Development

Use Node.js 26 or newer and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [the local app](http://localhost:3000). Run the same checks as CI before submitting a change.

```sh
pnpm lint
pnpm build
pnpm typecheck
pnpm test
```

Run `pnpm start` after building to serve the production build. Set `PORT` to change its listening port.

## Storage durability

SQLite uses WAL with `synchronous=NORMAL`. Committed transactions survive when the Relais process stops unexpectedly. A host crash or power loss can roll back recent transactions, lose acknowledged receipts, or restore a pending delivery that Discord already received.

## Licence

Relais is licensed under the [MIT License](LICENSE). See the [third-party notices](THIRD_PARTY_NOTICES.md) for bundled fonts.

Not affiliated with or endorsed by Dokploy or Discord.
