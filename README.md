# Relais

Relais is a self-hosted relay that stores Dokploy notifications in SQLite, evaluates routing rules, and delivers messages to Discord webhooks. Owners can configure and test destinations through the password-protected French interface.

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

`GET /api/health` answers with `{"status":"ok"}` when SQLite is available and the local worker has reported activity in the last 60 seconds. Otherwise it returns HTTP 503 with `{"status":"unavailable"}`.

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

## Route notifications with rules

Open **Règles** to create, edit, activate, or delete a rule. Choose the events and situations to send, add optional conditions, and select the channels and mentions. The editor previews the Discord message and shows which of the last ten Dokploy messages match the draft's event and conditions. Relay-detected situations are excluded from that count. Use **Envoyer un test** to check the draft in its selected channels. The test shows mentions without notifying anyone and does not appear in activity.

Select **Choisir un salon par défaut** to forward a message when no active rule matches. Choose **Aucun** to keep unmatched messages without forwarding them.

## Follow activity

Open **Activité** to see incoming Dokploy notifications and the state of their Discord deliveries. **Échecs** shows messages with a failed Discord delivery. Open a message to see its deliveries, the payload stored for each channel, and the original Dokploy notification. Use **Renvoyer** beside a failed delivery to queue the stored payload again. The failure remains visible while the retry is in progress. If the recipient changed, Relais asks you to confirm the new channel. If Discord refused the webhook address, use **Remplacer l’adresse** to open the destinations page.

Set `SENDING_PAUSED=true` to pause outbound Discord requests and leave incoming notifications unprocessed until sending resumes. While paused, **Abandonner les envois en attente** in **Activité** discards queued deliveries and unprocessed notifications.

## Delivery guarantees

SQLite uses WAL with `synchronous=NORMAL`. Committed transactions survive when the Relais process stops unexpectedly. A host crash or power loss can roll back recent transactions, lose acknowledged receipts, or restore a pending delivery that Discord already received.

Relais saves each Discord payload in SQLite before sending it. Every matching rule can queue a separate delivery. The default destination receives messages that match no rule, including unrecognized notifications. Dokploy connection tests stop after intake.

Pending deliveries normally survive a restart. Editing a rule leaves its queued payloads intact. Changing the recipient of a destination stops its pending deliveries. Rotating the token on the same webhook preserves them. Workers claim deliveries with a 60-second lease. After Discord confirms a delivery and Relais records its message ID, the queue never sends that delivery again.

- Rate limits pause the affected webhook, or all webhooks when Discord reports a global limit. The wait does not count as a retry attempt. A rate-limited delivery expires 24 hours after it was queued.
- Temporary Discord failures retry after approximately 5 seconds, 30 seconds, 2 minutes, 10 minutes, and 30 minutes. The delivery fails if the final retry fails.
- A refused webhook stops further queued calls to that webhook. Replace its address before requesting a resend.
- A lost response or a restart during a send can leave the result uncertain. Relais marks the delivery `uncertain` when it cannot confirm whether Discord received it. This stops automatic retries. Check the Discord channel before requesting a resend, since a resend can create a second message.

## Late backup alerts

Relais checks for silence in each backup series once a minute. Two recent backup notifications establish a daily pattern when they arrived within 26 hours of each other. After 26 hours of silence, Relais creates one late backup event and applies the same routing rules. A new backup notification starts a new observation period for that series.

If the worker misses more than 10 minutes of checks, Relais starts a fresh observation period on restart. This gives it 26 hours to observe incoming backups before raising an alert based on silence.

## Manage people and roles

Open **Personnes**, choose **Personne** or **Rôle**, and give the entry a display name. Enable Developer Mode in Discord to copy the user or role ID. The directory preserves the full ID and reserves the built-in mentions `@everyone` and `@here`. Use **Modifier** to edit or delete an entry. Relais protects entries referenced by a rule from deletion.

## Licence

Relais is licensed under the [MIT License](LICENSE). See the [third-party notices](THIRD_PARTY_NOTICES.md) for bundled fonts.

Relais is independent of Dokploy and Discord.
