# Contributing to GastroMap

Thank you for your interest in improving **GastroMap**! *(Versión en español: [CONTRIBUTING_ES.md](CONTRIBUTING_ES.md))*

## Licenses by Folder

Before opening a Pull Request, please note which license applies to each part of the repository:

| Folder / Component | License | Notes |
| --- | --- | --- |
| `src/`, `landing/`, `Dockerfile`, `docker-compose*.yml`, `scripts/` | **GPL-3.0-or-later** | Free software: self-hosted server, web/PWA, and landing |
| `android-app/` | **All rights reserved** (`UNLICENSED`) | Official mobile app (Google Play / official APK); do not redistribute without permission |

Contributions to the web/server codebase are accepted under **GPL-3.0-or-later**. If your change touches Server Action contracts, validation, or shared modals, please note in your PR whether `android-app/` needs to be kept in sync (**dual parity**).

## Development Workflow

1. Install dependencies:
   ```bash
   npm ci
   npm --prefix android-app ci
   ```
2. Start the local database and dev server:
   ```bash
   npm run dev
   ```
3. Before opening a PR, run the full preflight check:
   ```bash
   npm run preflight
   ```
   This verifies:
   - Version synchronization (`version:check`).
   - Complete translations across `es.json`, `en.json`, and `translations.csv` (`i18n:check`).
   - Static security rules (`security:check`).
   - TypeScript type-checking (web & Android).
   - ESLint (`--quiet`) and test suite (`npm test`).

## Languages (i18n)

All new visible text must be added to both `src/locales/es.json` and `src/locales/en.json`, and exported to `translations.csv` by running:

```bash
npm run i18n:export
```

## Reporting Bugs or Suggesting Features

- Use the Issue templates under `.github/ISSUE_TEMPLATE/`.
- For security vulnerabilities, **do not open a public issue**: follow [SECURITY.md](SECURITY.md).
- Look for `good first issue`, `help wanted`, and `self-hosting` labels if you want a scoped place to start.
