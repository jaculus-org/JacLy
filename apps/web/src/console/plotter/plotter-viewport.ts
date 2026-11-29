export interface PlotterViewport {
  min: number;
  max: number;
}

export function clampViewport(view: PlotterViewport, domain: PlotterViewport): PlotterViewport {
  const span = Math.min(view.max - view.min, domain.max - domain.min);
  const min = Math.max(domain.min, Math.min(view.min, domain.max - span));
  return { min, max: min + span };
}

export function zoomViewport(
  view: PlotterViewport,
  domain: PlotterViewport,
  factor: number,
  minimumSpan: number,
): PlotterViewport {
  const span = Math.max(minimumSpan, (view.max - view.min) * factor);
  const center = (view.min + view.max) / 2;
  return clampViewport(
    view.max === domain.max
      ? { min: view.max - span, max: view.max }
      : { min: center - span / 2, max: center + span / 2 },
    domain,
  );
}

export function panViewport(
  view: PlotterViewport,
  domain: PlotterViewport,
  direction: -1 | 1,
): PlotterViewport {
  const offset = direction * (view.max - view.min) * 0.75;
  return clampViewport({ min: view.min + offset, max: view.max + offset }, domain);
}
