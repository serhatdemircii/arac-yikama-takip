import { describe, expect, it } from 'vitest';
import { rangePreset } from './ranges';

describe('rangePreset (bugün 2026-12-22 Salı)', () => {
  const t = '2026-12-22';
  it('bu hafta Pazartesi–bugün', () => expect(rangePreset('thisWeek', t)).toEqual({ from: '2026-12-21', to: '2026-12-22' }));
  it('geçen hafta Pazartesi–Pazar', () => expect(rangePreset('lastWeek', t)).toEqual({ from: '2026-12-14', to: '2026-12-20' }));
  it('bu ay 1’i–bugün', () => expect(rangePreset('thisMonth', t)).toEqual({ from: '2026-12-01', to: '2026-12-22' }));
  it('geçen ay', () => expect(rangePreset('lastMonth', t)).toEqual({ from: '2026-11-01', to: '2026-11-30' }));
  it('Ocak’ta geçen ay Aralık', () => expect(rangePreset('lastMonth', '2027-01-05')).toEqual({ from: '2026-12-01', to: '2026-12-31' }));
  it('Pazar günü bu hafta', () => expect(rangePreset('thisWeek', '2026-12-27')).toEqual({ from: '2026-12-21', to: '2026-12-27' }));
});
