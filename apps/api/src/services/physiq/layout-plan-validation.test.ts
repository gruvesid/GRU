import { describe, expect, it } from 'vitest';
import { nameMatchScore, validatePlanVsSystem } from './layout-plan-validation';

describe('layout-plan-validation', () => {
  it('scores name overlap', () => {
    expect(nameMatchScore('Conveyor A', 'Conveyor A', null)).toBeGreaterThan(0.9);
    expect(nameMatchScore('Conveyor line A', 'Conveyor A', null)).toBeGreaterThan(0.4);
  });

  it('passes when approved rows align with site assets', () => {
    const assets = [{ id: 'a1', name: 'Pump 1', external_id: 'P-1' }];
    const matches = [
      { asset_id: 'a1', matched_text: 'Pump 1', confidence: 0.8, approved: true },
    ];
    const v = validatePlanVsSystem(matches, assets, {});
    expect(v.valid).toBe(true);
    expect(v.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
  });

  it('fails when asset is not on site', () => {
    const assets = [{ id: 'a1', name: 'Pump 1', external_id: null }];
    const matches = [{ asset_id: 'x', matched_text: 'Pump 1', confidence: 0.9, approved: true }];
    const v = validatePlanVsSystem(matches, assets, {});
    expect(v.valid).toBe(false);
  });

  it('requires recent readings when enabled', () => {
    const assets = [{ id: 'a1', name: 'Pump 1', external_id: null }];
    const matches = [{ asset_id: 'a1', matched_text: 'Pump 1', confidence: 0.9, approved: true }];
    const v = validatePlanVsSystem(matches, assets, {
      require_recent_readings: true,
      assets_with_recent_readings: new Set(),
    });
    expect(v.valid).toBe(false);
    const ok = validatePlanVsSystem(matches, assets, {
      require_recent_readings: true,
      assets_with_recent_readings: new Set(['a1']),
    });
    expect(ok.valid).toBe(true);
  });
});
