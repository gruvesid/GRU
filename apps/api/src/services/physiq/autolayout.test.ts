import { describe, expect, it } from 'vitest';
import { computeGridV1Layout, computeTreeV1Layout } from './autolayout';

describe('computeGridV1Layout', () => {
  it('places a single unassigned asset at origin lane when there are no lines', () => {
    const { lines, assets } = computeGridV1Layout([], [{ id: 'a1', line_id: null }]);
    expect(Object.keys(lines)).toHaveLength(0);
    expect(assets.a1).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('spreads two lines on X and keeps assets on their line Z stacks', () => {
    const lines = [{ id: 'L1' }, { id: 'L2' }];
    const assets = [
      { id: 'A1', line_id: 'L1' },
      { id: 'A2', line_id: 'L1' },
      { id: 'B1', line_id: 'L2' },
    ];
    const { lines: lp, assets: ap } = computeGridV1Layout(lines, assets, { lineGap: 8, assetGap: 3.2 });
    expect(lp.L1.x).toBe(-4);
    expect(lp.L2.x).toBe(4);
    expect(ap.A1).toEqual({ x: -4, y: 0, z: -1.6 });
    expect(ap.A2).toEqual({ x: -4, y: 0, z: 1.6 });
    expect(ap.B1).toEqual({ x: 4, y: 0, z: 0 });
  });

  it('is deterministic for same inputs', () => {
    const lines = [{ id: 'x' }, { id: 'y' }];
    const assets = [{ id: 'p', line_id: 'x' }];
    const a = computeGridV1Layout(lines, assets);
    const b = computeGridV1Layout(lines, assets);
    expect(a).toEqual(b);
  });

  it('ignores invalid line_id and groups asset into nolines lane', () => {
    const lines = [{ id: 'L1' }];
    const { assets: ap } = computeGridV1Layout(lines, [{ id: 'orphan', line_id: 'missing-line' }], { lineGap: 8, assetGap: 2 });
    // Extra lane index = lines.length → spread(1, 2, 8) = 4
    expect(ap.orphan.x).toBe(4);
    expect(ap.orphan.z).toBe(0);
  });

  it('tree layout places two lines on a ring', () => {
    const lines = [{ id: 'A' }, { id: 'B' }];
    const assets = [{ id: 'x', line_id: 'A' }];
    const { lines: lp, assets: ap } = computeTreeV1Layout(lines, assets, { ringRadius: 10, assetRadius: 2 });
    expect(lp.A.x).toBeCloseTo(10, 5);
    expect(lp.B.x).toBeCloseTo(-10, 5);
    expect(ap.x.x).toBeGreaterThan(9);
  });
});
