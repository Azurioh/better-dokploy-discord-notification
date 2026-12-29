# Security policy

Until the first release, only the latest commit on `main` is supported.

## Reporting vulnerabilities

Report vulnerabilities privately through the repository’s [Security tab](https://github.com/Azurioh/better-dokploy-discord-notification/security). Select **Report a vulnerability** and include enough detail to reproduce the issue. Never report vulnerabilities in a public issue.

## Deployment boundary

Relais protects the owner interface with password authentication, login throttling, and CSRF protection. The Dokploy intake URL contains a secret. Relais encrypts that secret and Discord webhook tokens at rest.

Anyone with both the volume and `APP_SECRET` can read Discord webhook addresses. The database also holds notification history, which can include deployment details. Restrict access to the volume, backups, runtime settings, and host. Keep `APP_SECRET` in separate secure storage.

Use HTTPS on the public origin and restrict direct access to the application port. Keep the Dokploy intake URL out of shared logs and messages. Replace it in Relais and Dokploy if it is exposed.
