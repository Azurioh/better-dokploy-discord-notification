# Relais

Relais receives native Dokploy notifications and sends them to Discord channels using your routing rules. A French, password-protected interface shows what arrived and where it went. Relais runs as one container with one SQLite volume.

## Screenshots

![Activity history in dark mode, with delivery status for fictional projects](docs/screenshots/activity.png)
![Rule editor in dark mode, with a production filter and live Discord preview](docs/screenshots/rule-editor.png)
![Activity history on a phone in light mode, with the bottom navigation visible](docs/screenshots/phone.png)

## Quick start

From a checkout of this repository, create your local settings file.

```sh
umask 077
cp .env.example .env
openssl rand -hex 32
```

Set `APP_SECRET` to the generated value and choose a strong, unique `APP_PASSWORD`. Save `APP_SECRET` in your password manager. The volume backup does not include it. If you lose it, you must enter your Discord webhook addresses again.

```sh
docker build --tag relais:local .
docker volume create relais-data
docker run --detach --name relais --publish 127.0.0.1:3000:3000 \
  --env-file .env --env DATA_DIR=/data \
  --mount type=volume,source=relais-data,target=/data relais:local
```

Open [Relais on localhost](http://localhost:3000) and sign in. The published port is loopback-only. For remote access, put Relais behind an HTTPS reverse proxy and set `APP_URL` to the public HTTPS origin.

## Install on Dokploy

1. Create an **Application** in a project environment. In **Settings → Source**, select a Git provider, this repository, your deployment branch and the root build path `/`. Under **Settings → Build → Build Type**, choose **Dockerfile** and set its path to `Dockerfile`. [Applications](https://docs.dokploy.com/docs/core/applications) · [Build Type](https://docs.dokploy.com/docs/core/applications/build-type)
2. In **Settings → Volumes → Volumes/Mounts**, add a **Volume Mount** named `relais-data` with mount path `/data`. In **Environment**, set `APP_URL`, `APP_PASSWORD`, and `APP_SECRET` as shown below. Generate and store the secret as in Quick start. Use the runtime environment fields for credentials and leave **Create .env file** off. [Volumes and Swarm settings](https://docs.dokploy.com/docs/core/applications/advanced) · [Environment variables](https://docs.dokploy.com/docs/core/variables)
3. In **Settings → Networking → Domains**, add your domain with container port **3000**, **HTTPS** enabled and a valid certificate. Set `APP_URL` to that exact HTTPS origin. [Domains](https://docs.dokploy.com/docs/core/domains)
4. In **Settings → Deploy → Swarm**, use **one replica**. Set **Order** to **Stop first** in both **Update config** and **Rollback config** so only one process writes to the volume. Keep the application on the node that holds its volume. In **Health check**, paste the JSON test below. Set **Interval** to 10 seconds, **Timeout** to 3, **Start period** to 20 and **Retries** to 3. Deploy the application. [Swarm settings](https://docs.dokploy.com/docs/core/applications/advanced#swarm-settings)

   ```json
   ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => { process.exit(r.ok ? 0 : 1); }).catch(() => { process.exit(1); })"]
   ```

5. Open Relais over HTTPS. In **Réglages**, select **Copier l’adresse**. In Dokploy, open **Settings → Notifications → Add notification**, choose **Discord**, paste the exact address into **Webhook URL** and select the events you want. Click **Test** and check **Réglages** for the receipt, then save the notification. Treat the copied address as a credential. If it leaks, select **Créer une nouvelle adresse** and replace it in Dokploy. [Notifications](https://docs.dokploy.com/docs/core/overview) · [Discord provider](https://docs.dokploy.com/docs/core/discord)

In Relais, add a Discord webhook under **Destinations → Ajouter un salon**, then create a rule in **Règles** or choose a default destination. **Activité** shows arrivals and deliveries, including failures you can resend.

## Configuration

| Variable         | Value                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `APP_URL`        | Required origin without a path. Use HTTPS for a public domain and `http://localhost:3000` for Quick start.                      |
| `APP_PASSWORD`   | Required owner password of 12 or more characters. Changing it invalidates existing sessions on restart.                         |
| `APP_SECRET`     | Required encryption secret of 32 or more characters. Preserve it across updates and store it separately from the volume backup. |
| `DATA_DIR`       | Directory containing `relais.db`. Defaults to `/data` in the image and `./data` for local development.                          |
| `TZ`             | IANA time zone for displayed dates and times, `Europe/Paris` by default.                                                        |
| `PORT`           | Listening port, `3000` by default. Keep 3000 for the Dokploy settings above.                                                    |
| `HOST`           | Listen address, set to `0.0.0.0` by the image.                                                                                  |
| `SENDING_PAUSED` | Set to `true` for restore reconciliation. Defaults to `false`.                                                                  |
| `NODE_ENV`       | Node.js environment, set to `production` by the image.                                                                          |

Set your reverse proxy to append the client address as the final entry in `X-Forwarded-For`. Relais uses that entry for per-client login throttling. `GET /api/health` returns HTTP 200 when SQLite and the local worker are healthy, or 503 otherwise.

## Update

Back up the volume and keep the same `APP_SECRET`. On Dokploy, select the revision in **Settings → Source** and redeploy. For the Quick start installation, check out the desired revision and rebuild with the same `docker build` command. Then recreate the container using its current `/data` volume.

```sh
RELAIS_VOLUME=$(docker container inspect --format '{{range .Mounts}}{{if and (eq .Type "volume") (eq .Destination "/data")}}{{.Name}}{{end}}{{end}}' relais) &&
  test -n "$RELAIS_VOLUME" &&
  docker stop relais &&
  docker rm relais &&
  docker run --detach --name relais --publish 127.0.0.1:3000:3000 \
    --env-file .env --env DATA_DIR=/data \
    --mount "type=volume,source=$RELAIS_VOLUME,target=/data" relais:local
```

Relais applies pending migrations at startup. Verify `/api/health` and sign in after updating.

## Back up and restore

SQLite runs in WAL mode. Stop Relais before copying the whole volume, including any SQLite sidecar files. In Dokploy, use **Settings → Volume backups** with **Stop service during backup** enabled. Keep `APP_SECRET` in separate secure storage. [Dokploy volume backups](https://docs.dokploy.com/docs/core/volume-backups)

For the Quick start installation, archive the volume mounted by the stopped container. A successful archive replaces `relais-data.tar.gz`.

```sh
umask 077
docker stop relais &&
  docker run --rm --volumes-from relais:ro \
    relais:local tar -C /data -czf - . > relais-data.tar.gz.new &&
  mv relais-data.tar.gz.new relais-data.tar.gz
docker start relais
```

To restore in Dokploy, stop Relais and open **Settings → Volume backups → Restore**. Enter a new, unused volume name for each restore. In **Volumes/Mounts**, mount that restored volume at `/data`. Edit the **Volume** field of your backup job to select the restored volume for subsequent backups. [Dokploy restore process](https://docs.dokploy.com/docs/core/volume-backups#restore-process)

For Quick start, stop Relais and restore the whole archive into a new volume with a generated name. Keep the name and use the same shell for the restart command.

```sh
docker stop relais &&
  RESTORED_VOLUME=$(docker volume create) &&
  docker run --rm --interactive --mount "type=volume,source=$RESTORED_VOLUME,target=/data" \
    relais:local tar -C /data -xzf - < relais-data.tar.gz &&
  docker rm relais &&
  printf 'Restored volume: %s\n' "$RESTORED_VOLUME"
```

Before starting Relais on the restored volume, set `SENDING_PAUSED=true` in the Dokploy environment or the Quick start `.env` file. The archive may contain receipts and deliveries that already reached Discord after the backup. Paused mode prevents Relais from replaying them during verification.

Use the original `APP_SECRET` and deploy the paused application in Dokploy. For Quick start, recreate the container from the restored volume after extraction succeeds.

```sh
test -n "$RESTORED_VOLUME" &&
  docker run --detach --name relais --publish 127.0.0.1:3000:3000 \
    --env-file .env --env DATA_DIR=/data \
    --mount "type=volume,source=$RESTORED_VOLUME,target=/data" relais:local
```

Check `/api/health`, sign in, and verify Activity and the destinations. Check Discord before deciding whether to keep any pending work. In **Activité**, choose **Abandonner les envois en attente** and confirm to discard every pending delivery and unprocessed receipt while preserving the history. This also discards work received while paused up to the confirmation. Once you are ready to resume, set `SENDING_PAUSED=false` and recreate the container with the restored volume or redeploy. Keep the old volume until you have verified the restore.

## Known limits

- Dokploy sends no notification for failed application redeployments, Compose redeployments, or preview deployments.
- Dokploy includes the environment name only on successes. A failure before that environment’s first successful deployment has no environment name.
- Backup size is available only for Dokploy’s own backups. Volume backups carry the job name instead of the application name.
- Server threshold alerts stopped in Dokploy v0.31.13.
- Dokploy does not retry failed notification requests. Notifications sent while Relais is down are lost, including during its own redeployment and volume backups.
- Relais keeps every message. The database grows until you manage its storage.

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

## Development

Use Node.js 26 and the pnpm version pinned in `package.json`. Run `pnpm install --frozen-lockfile`, set up `.env` as in Quick start and launch `pnpm dev`. For a local production build, run `pnpm build` and `pnpm start` with `drizzle/` beside `.output/`. See [Contributing](CONTRIBUTING.md) for verification and screenshot commands.

## Licence

Relais uses the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for dependency licences.

Relais is not affiliated with Dokploy or Discord.
