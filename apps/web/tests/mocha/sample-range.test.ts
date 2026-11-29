import { getSamplePlotPoints } from '@jaculus/telemetry-plotter';
import { expect } from 'chai';
import 'mocha';

const history = [
  { timestamp: 1000, value: 1 },
  { timestamp: 2000, value: 2 },
  { timestamp: 7000, value: 3 },
  { timestamp: 8100, value: 4 },
];

describe('getSamplePlotPoints', () => {
  it('shows the last received samples at equal spacing or their original timestamps', () => {
    const index = getSamplePlotPoints(history, { mode: 'samples', count: 3, scale: 'index' }, 8200);
    const time = getSamplePlotPoints(history, { mode: 'samples', count: 3, scale: 'time' }, 8200);
    expect(index).to.deep.equal([
      { x: 1, y: 2 },
      { x: 2, y: 3 },
      { x: 3, y: 4 },
    ]);
    expect(time.map((point) => point.x)).to.deep.equal([2000, 7000, 8100]);
  });

  it('uses a fixed time window and breaks the line at gaps larger than sampling jitter', () => {
    const points = getSamplePlotPoints(
      history,
      { mode: 'expected', count: 7, intervalMs: 1000 },
      8200,
    );
    expect(points).to.deep.equal([
      { x: 2000, y: 2 },
      { x: 3000, y: null },
      { x: 7000, y: 3 },
      { x: 8100, y: 4 },
    ]);
  });

  it('drops old samples as the expected window advances without incoming data', () => {
    expect(
      getSamplePlotPoints(history, { mode: 'expected', count: 2, intervalMs: 1000 }, 12000),
    ).to.deep.equal([]);
  });
});
