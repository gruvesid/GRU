import { describe, expect, it } from 'vitest';
import { extractLayoutFromOcrRich, extractLayoutFromOcrText } from './layout-from-diagram';

describe('extractLayoutFromOcrText', () => {
  it('scores matched asset names higher', () => {
    const out = extractLayoutFromOcrText('Freezer Unit 01 near dock. Pump A offline.', [
      { id: 'a1', name: 'Freezer Unit 01', line_id: 'l1' },
      { id: 'a2', name: 'Compressor 02', line_id: 'l1' },
    ]);
    const m1 = out.matches.find((m) => m.asset_id === 'a1');
    const m2 = out.matches.find((m) => m.asset_id === 'a2');
    expect(m1?.confidence).toBeGreaterThan(m2?.confidence ?? 0);
    expect(out.confidence_avg).toBeGreaterThan(0);
  });

  it('creates deterministic lane/grid positions', () => {
    const out = extractLayoutFromOcrText('x', [
      { id: 'a1', name: 'Asset 1', line_id: 'line-1' },
      { id: 'a2', name: 'Asset 2', line_id: 'line-2' },
      { id: 'a3', name: 'Asset 3', line_id: 'line-2' },
    ]);
    const a2 = out.matches.find((m) => m.asset_id === 'a2');
    const a3 = out.matches.find((m) => m.asset_id === 'a3');
    expect(a2?.position.x).toBe(4);
    expect(a3?.position.x).toBe(4);
    expect(a2?.position.z).toBeLessThan(a3?.position.z ?? 0);
  });
});

describe('extractLayoutFromOcrRich', () => {
  it('uses OCR bbox centers for matched assets', () => {
    const out = extractLayoutFromOcrRich(
      'Pump 101 and Chiller 7',
      [
        { id: 'a1', name: 'Pump 101', line_id: 'l1' },
        { id: 'a2', name: 'Chiller 7', line_id: 'l1' },
      ],
      [
        {
          text: 'Pump 101',
          confidence: 0.98,
          bbox: [
            [80, 20],
            [120, 20],
            [120, 60],
            [80, 60],
          ],
        },
        {
          text: 'Chiller 7',
          confidence: 0.91,
          bbox: [
            [250, 150],
            [310, 150],
            [310, 210],
            [250, 210],
          ],
        },
      ],
      { width: 400, height: 240 }
    );
    const pump = out.matches.find((m) => m.asset_id === 'a1');
    const chiller = out.matches.find((m) => m.asset_id === 'a2');
    expect(pump?.matched_text).toBe('Pump 101');
    expect(chiller?.matched_text).toBe('Chiller 7');
    expect(pump?.bbox).toEqual([80, 20, 120, 60]);
    expect(chiller?.position.x).toBeGreaterThan(pump?.position.x ?? 0);
    expect(chiller?.position.z).toBeGreaterThan(pump?.position.z ?? 0);
  });

  it('does not reuse the same OCR block for different numbered assets', () => {
    const out = extractLayoutFromOcrRich(
      'Pump 101 and Pump 102',
      [
        { id: 'a1', name: 'Pump 101', line_id: 'l1' },
        { id: 'a2', name: 'Pump 102', line_id: 'l1' },
      ],
      [
        {
          text: 'Pump 101',
          confidence: 0.95,
          bbox: [
            [20, 20],
            [60, 20],
            [60, 50],
            [20, 50],
          ],
        },
      ],
      { width: 300, height: 200 }
    );
    const pump101 = out.matches.find((m) => m.asset_id === 'a1');
    const pump102 = out.matches.find((m) => m.asset_id === 'a2');
    expect(pump101?.matched_text).toBe('Pump 101');
    expect(pump101?.bbox).toEqual([20, 20, 60, 50]);
    expect(pump102?.matched_text).toBeNull();
    expect(pump102?.bbox).toBeNull();
    expect(pump102?.confidence).toBeLessThan(pump101?.confidence ?? 0);
  });
});

