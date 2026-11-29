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

## Plot range and horizontal scale

JacLy starts with a 30-second live window. Open Plotter options and choose Range to change the display window. JacLy saves the applied range in the browser.

| Mode | Visible range | Horizontal spacing |
| --- | --- | --- |
| Recent time | Last *T* seconds, with 30 seconds as the default | Actual timestamps. Inactivity occupies time on the chart. |
| Recent samples | Last *N* received values per key | Sample index by default. Adjacent received values are equally spaced, even after a long pause. An advanced timestamp scale can show gaps while keeping the count limit. |
| Expected samples | Last *N* expected slots at a configured interval *Δt* | Actual time over *N × Δt*. Missing slots stay empty and the range advances with time. |

If only one value arrives every five seconds, a 500-slot window at a one-second interval spans 500 seconds and contains roughly 100 values. A 500-received-value window still shows up to 500 values and compresses the gaps. Expected-sample mode breaks the line when consecutive values are more than 1.5 configured intervals apart.

All modes reuse the timestamps in the retained console buffer. Received-sample limits apply per series, and sample-order axes start at 1 for each series. The buffer bounds the history independently of the displayed range. Pause freezes the samples and the end of the expected-sample window.

In received-sample and expected-sample modes, Chart navigation provides zoom and horizontal panning. Zooming pauses the live plot. Full range resets the view while keeping it paused, and Resume returns to the live view.
