import { getVisiblePoints } from '@jaculus/telemetry-plotter';
import { expect } from 'chai';
import 'mocha';

describe('getVisiblePoints', () => {
  it('includes the window boundaries and retains the original timestamps', () => {
    const points = [999, 1000, 4500, 7000, 7001].map((timestamp) => ({ timestamp, value: 1 }));
    expect(getVisiblePoints({ temperature: points }, 'temperature', 6000, 7000)).to.deep.equal(
      points.slice(1, 4),
    );
  });

  it('returns no points for an unknown series', () => {
    expect(getVisiblePoints({}, 'temperature', 6000, 7000)).to.deep.equal([]);
  });
});
