import { describe, it, expect } from 'vitest';
import { summarizeDay, periodReport, ownerReport, worstOffenders } from '../src/reports';
import type { Vehicle, Visit, DayInfo } from '../src/types';

const mk = (plateNorm: string, washDays: Vehicle['washDays'], ownerName: string): Vehicle => ({
  plateNorm, plate: plateNorm, ownerName, ownerPhone: '', note: '', washDays,
  active: true, createdDate: '2026-12-01', deactivatedDate: null,
});
const A = mk('A_NORM', [2], 'Ali Veli');
const B = mk('B_NORM', [2], ' ali veli ');
const C = mk('C_NORM', [3], 'Ayşe');
const vs = [A, B, C];
const visit = (date: string, plateNorm: string): Visit =>
  ({ date, dayKey: Number(date.replaceAll('-', '')), plateNorm, markedAt: new Date(), markedBy: 'u' });
const visits = [visit('2026-12-22', 'A_NORM'), visit('2026-12-22', 'C_NORM')];

describe('summarizeDay', () => {
  it('beklenen, gelen ve gelmeyenleri sayar; yıkama günü olmayanın kaydını saymaz', () => {
    expect(summarizeDay(vs, { date: '2026-12-22', holiday: false }, visits))
      .toEqual({ date: '2026-12-22', expected: 2, arrived: 1, missing: ['B_NORM'], holiday: false });
  });
  it('tatilde sıfırdır', () => {
    expect(summarizeDay(vs, { date: '2026-12-22', holiday: true }, visits))
      .toEqual({ date: '2026-12-22', expected: 0, arrived: 0, missing: [], holiday: true });
  });
});

const days: DayInfo[] = ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29']
  .map((date) => ({ date, holiday: false }));

describe('periodReport', () => {
  const stats = periodReport(vs, days, visits);
  it('araç başına beklenen/gelen/oran', () => {
    expect(stats.find((s) => s.plateNorm === 'A_NORM')).toMatchObject({ expected: 2, arrived: 1, missed: 1, rate: 0.5 });
    expect(stats.find((s) => s.plateNorm === 'C_NORM')).toMatchObject({ expected: 1, arrived: 0, missed: 1, rate: 0 });
  });
  it('oran artan sıralı', () => {
    expect(stats.map((s) => s.plateNorm)).toEqual(['B_NORM', 'C_NORM', 'A_NORM']);
  });
});

it('ownerReport aynı kişiyi boşluk/harf büyüklüğü fark etmeden gruplar', () => {
  const owners = ownerReport(periodReport(vs, days, visits));
  const ali = owners.find((o) => o.ownerName.toLocaleLowerCase('tr') === 'ali veli')!;
  expect(ali).toMatchObject({ vehicles: 2, expected: 4, arrived: 1, missed: 3, rate: 0.25 });
  expect(owners).toHaveLength(2);
});

it('worstOffenders en çok kaçıranları döndürür', () => {
  const w = worstOffenders(periodReport(vs, days, visits), 1);
  expect(w.map((s) => s.plateNorm)).toEqual(['B_NORM']);
  expect(worstOffenders(periodReport(vs, days, [...visits, visit('2026-12-29', 'A_NORM'), visit('2026-12-29', 'B_NORM')]), 10)
    .every((s) => s.missed > 0)).toBe(true);
});
