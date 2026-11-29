import { expect } from 'chai';
import {
  clampViewport,
  panViewport,
  zoomViewport,
} from '../../src/console/plotter/plotter-viewport';

describe('plotter viewport', () => {
  const domain = { min: 1, max: 500 };

  it('anchors the first zoom on the latest samples and recenters after panning', () => {
    const recent = zoomViewport(domain, domain, 0.5, 1);
    expect(recent).to.deep.equal({ min: 250.5, max: 500 });
    const older = panViewport(recent, domain, -1);
    expect(zoomViewport(older, domain, 0.5, 1)).to.deep.equal({
      min: 125.75,
      max: 250.5,
    });
  });

  it('clamps panning at each edge and zooming out to the full range', () => {
    const view = { min: 20, max: 120 };
    expect(panViewport(view, domain, -1)).to.deep.equal({ min: 1, max: 101 });
    expect(panViewport({ min: 370, max: 470 }, domain, 1)).to.deep.equal({
      min: 400,
      max: 500,
    });
    expect(zoomViewport(view, domain, 8, 1)).to.deep.equal(domain);
  });

  it('respects the minimum span and clamps to shorter data after changing series', () => {
    expect(zoomViewport({ min: 496, max: 500 }, domain, 0.5, 3)).to.deep.equal({
      min: 497,
      max: 500,
    });
    const shorter = { min: 1, max: 20 };
    expect(clampViewport({ min: 460, max: 500 }, shorter)).to.deep.equal(shorter);
  });
});
