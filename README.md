# Relais

Relais is a self-hosted project for relaying Dokploy notifications to Discord. The current build provides password access, a French settings page for light, dark and automatic appearance, a SQLite health check, and durable intake of Dokploy notifications. Owners can configure and test Discord destinations. Automatic forwarding is still in development.

## Getting started

Use Node.js 26 or newer and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
```

Set `APP_PASSWORD` and `APP_SECRET` in `.env`. You can generate the encryption secret with this command.

```sh
node -p 'require("node:crypto").randomBytes(32).toString("base64url")'
```

| Variable       | Value                                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `APP_URL`      | Required public HTTP or HTTPS origin, without a path. Use the HTTPS origin if a proxy terminates TLS.                             |
| `APP_PASSWORD` | Required owner password with at least 12 characters. Changing it revokes existing sessions at the next start.                     |
| `APP_SECRET`   | Required encryption secret with at least 32 characters. Keep it outside the database volume and retain it across restarts.        |
| `DATA_DIR`     | Directory containing `relais.db`. Defaults to `./data`.                                                                           |
| `TZ`           | IANA time zone. Defaults to `Europe/Paris`.                                                                                       |
| `PORT`         | Listening port. Defaults to `3000`. Set it in the shell environment or use `pnpm dev --port` to change the Vite development port. |

Start development with `pnpm dev`, then open the local app at the origin in `APP_URL`. To serve the production build, run `pnpm build` and `pnpm start` from the project directory. Keep the `drizzle/` directory alongside the build so startup can apply migrations.

With a reverse proxy, configure it to append the client address as the final entry in `X-Forwarded-For`. Relais uses that entry to apply the per-client login limit.

`GET /api/health` answers with `{"status":"ok"}` when SQLite is available and `{"status":"unavailable"}` with HTTP 503 when the query fails.

## Connect Dokploy

1. Sign in to Relais, open **Réglages** and select **Copier l’adresse**.
2. In Dokploy, open **Settings → Notifications → Add Notification** and choose the **Discord** provider.
3. Paste the copied address into **Webhook URL** and tick every event.
4. Select **Test Notification**. The test should appear in **Réglages** within a few seconds.

Use the exact address so Dokploy can post without a redirect. Optionally, when both services run on the same server and share the Dokploy network, use `http://<service name>:3000/api/webhooks/dokploy/<secret>`. Keep the same path and secret from the copied address.

Treat the address as a credential. If it leaks, select **Créer une nouvelle adresse** in Réglages, then copy the new address into Dokploy. The old address stops accepting requests immediately. If you change `APP_SECRET`, the existing address still accepts requests, but Relais cannot copy it anymore. Create a new address when you need to copy it again.

## Configure Discord destinations

Open **Destinations** and choose **Ajouter un salon**. In Discord, edit the channel and open **Integrations → Webhooks** to copy its webhook URL. Relais checks the webhook and sends a connection message before saving the destination. The webhook token is encrypted and the address is hidden after you save it.

Use **Envoyer un test** to check a saved destination. If Discord refuses the address, use **Modifier** to enter a replacement. A blank address keeps the existing webhook.

## Manage people and roles

Open **Personnes**, choose **Personne** or **Rôle**, and give the entry a display name. Enable Developer Mode in Discord to copy the user or role ID. The directory preserves the full ID and reserves the built-in mentions `@everyone` and `@here`. Use **Modifier** to edit or delete an entry. Relais protects entries referenced by a rule from deletion.

## Storage durability

SQLite uses WAL with `synchronous=NORMAL`. Committed transactions survive when the Relais process stops unexpectedly. A host crash or power loss can roll back recent transactions, lose acknowledged receipts, or restore a pending delivery that Discord already received.

## Licence

Relais is licensed under the [MIT License](LICENSE). See the [third-party notices](THIRD_PARTY_NOTICES.md) for bundled fonts.

Relais is independent of Dokploy and Discord.
