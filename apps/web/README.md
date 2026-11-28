# JacLy Web

Browser application for JacLy and Jaculus projects. It provides the visual editor, project management, device connection, console output, installer views, documentation pages, and Wokwi simulator integration.

## Development

Use Node.js `20.19` or newer, or Node.js `22.12` or newer.

```bash
pnpm --filter @jaculus/jacly-web dev
pnpm --filter @jaculus/jacly-web build
pnpm --filter @jaculus/jacly-web test
```

Production files are written to `apps/web/dist`. The local development server runs at http://localhost:5445. Web Serial requires a Chromium-based browser, such as Chrome or Edge.

The deployed app is intended to be available at https://jacly.jaculus.org.

## Blockly browser smoke test

Run the smoke test against the production build in Chromium. The test provides a local project template and block package through Playwright. It checks the versioned Blockly sprite URL and opens the generated code panel.

```bash
pnpm --filter @jaculus/jacly-web exec playwright install chromium
pnpm exec turbo build --filter=@jaculus/jacly-web
JACLY_PLAYWRIGHT_PREVIEW=1 pnpm --filter @jaculus/jacly-web test:playwright --project=chromium blockly-smoke.spec.ts
```

## License

Everything in this repository, unless otherwise noted, is licensed under the MIT License. See [../../LICENSE](../../LICENSE).
