# Changelog

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Validated configuration and SQLite storage with startup migrations and encrypted intake credentials.
- Owner login with throttling, password rotation, persistent sessions, and CSRF protection.
- A French application shell with light, dark, and automatic appearance settings.
- A secret intake endpoint that stores Dokploy notifications and records connection tests.
- Masked Dokploy setup, live test status, and intake address copying and replacement in Réglages.
- Chromium checks against the production build at desktop and phone widths.
- Discord destination management with encrypted webhook tokens, direct tests, and delivery status.
- A directory for Discord users and roles, with rule usage counts and protected deletion.
- Transactional rule storage, routing, and default destinations.
- A rule list and editor with live Discord preview, recent matches, fallback channel settings, and ping-free test sends.
- A durable Discord delivery queue with bounded retries, shared rate limits, and explicit resends.
- Late backup alerts with an observation window that resets after a relay outage.
- Activity history with delivery results, recent failure alerts, and a failures filter.
- Message details with per-channel previews, original Dokploy notifications, and manual resends.
- A single non-root container with persistent storage, a health check, and a CI smoke test.
- Browser checks for accessibility, layout, reduced motion, and same-origin assets in both themes.
- Dokploy and standalone installation, update, and backup instructions with seeded screenshots.

### Changed

- The health endpoint checks both SQLite availability and the local worker heartbeat.

### Fixed

- Browser schema validation runs under the existing content security policy.
- Rule toggle names include their visible labels.
- Sent-message previews resolve saved Discord mentions and label missing people and roles.
- Activity keeps the date and time together and clips desktop rows to the table’s rounded border.
