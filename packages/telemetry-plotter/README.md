# Jaculus telemetry plotter

Headless TypeScript package for JacLy and other telemetry clients. It parses Jaculus console entries, tracks the latest value and history of each key, and selects points inside a timestamp window. The package has no runtime dependencies and uses numbers and plain objects so snapshots can cross a webview message boundary.

```ts
import {
  ConsoleTelemetryService,
  DEFAULT_WINDOW_DURATION_MS,
  getVisiblePoints,
} from '@jaculus/telemetry-plotter';

const telemetry = new ConsoleTelemetryService();
const now = new Date();
const snapshot = telemetry.extractTelemetry([
  { type: 'out', timestamp: now, content: 'temperature: 23.5; humidity: 60' },
]);
const points = getVisiblePoints(
  snapshot.historyEntries,
  'temperature',
  DEFAULT_WINDOW_DURATION_MS,
  now.getTime(),
);
```

## VS Code integration

Add a Webview View to the Jaculus sidebar for the graph. The extension's device monitor can decode and frame device output into complete entries before calling the shared package. The extension host can retain the snapshot while the view is hidden and send it on startup, then send updates via webview messages. Bundle scripts locally and use VS Code theme tokens for the graph and controls. JacLy's current React controls, Chart.js configuration, and theme stay in JacLy.

Build this package with `pnpm --filter @jaculus/telemetry-plotter build`. Its packed output contains JavaScript and types for use by the separate npm-based extension repository. The package needs to be published or distributed as a tarball before that repository can depend on a version in CI.

## Phase 2 — Plot range and horizontal scale

Keep the current 30-second live window as the default and put the advanced controls in the plotter toolbar. Treat the display range, horizontal scale, and memory retention as separate settings.

| Mode | Visible range | Horizontal spacing |
| --- | --- | --- |
| Recent time | Last *T* seconds, with 30 seconds as the default | Actual timestamps. Inactivity occupies time on the chart. |
| Recent samples | Last *N* received values per key | Sample index by default. Adjacent received values are equally spaced, even after a long pause. An advanced timestamp scale can show gaps while keeping the count limit. |
| Expected samples | Last *N* expected slots at a configured interval *Δt* | Actual time over *N × Δt*. Missing slots stay empty and the range advances with time. |

If only one value arrives every five seconds, a 500-slot window at a one-second interval spans 500 seconds and contains roughly 100 values. A 500-received-value window still shows up to 500 values and compresses the gaps. Timestamp-based modes can break the line at missing slots so a long silence does not look like measured data.

Continue storing timestamps in all modes so switching views can reuse retained data. Size retention independently of the selected range and keep a memory bound. Define the multi-series sample alignment, handling of late arrivals, and freeze behavior before adding the controls.
