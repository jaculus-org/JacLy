import { getPlottedTelemetry, telemetryToCsv } from '@jaculus/telemetry-plotter';
import { expect } from 'chai';

describe('telemetry CSV', () => {
  it('aligns series by UTC time, blanks missing cells and retains repeated samples', () => {
    expect(
      telemetryToCsv({
        speed: [
          { timestamp: 1000, value: 1 },
          { timestamp: 1000, value: 2 },
        ],
        'target, "raw"': [{ timestamp: 2000, value: 3 }],
      }),
    ).to.equal(
      'time (UTC),speed,"target, ""raw"""\r\n' +
        '1970-01-01T00:00:01.000Z,1,\r\n' +
        '1970-01-01T00:00:01.000Z,2,\r\n' +
        '1970-01-01T00:00:02.000Z,,3\r\n',
    );
    expect(telemetryToCsv({ speed: [] })).to.be.undefined;
  });

  it('exports only real plotted samples in the viewport and restores ordinal timestamps', () => {
    const samples = [1, 2, 3, 4].map((value) => ({ timestamp: value * 1000, value }));
    expect(
      getPlottedTelemetry(
        [
          {
            key: 'speed',
            ordinalSamples: samples,
            points: [
              { x: 1, y: 2 },
              { x: 2, y: 3 },
              { x: 3, y: 4 },
            ],
          },
        ],
        { min: 2, max: 3 },
      ),
    ).to.deep.equal({ speed: samples.slice(2) });
    expect(
      getPlottedTelemetry(
        [
          {
            key: 'speed',
            points: [
              { x: 1000, y: null },
              { x: 2000, y: 2 },
            ],
          },
        ],
        { min: 0, max: 3000 },
      ),
    ).to.deep.equal({ speed: [samples[1]] });
  });
});
