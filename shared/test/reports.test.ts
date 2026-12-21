import { describe, it, expect } from 'vitest';
import { summarizeDay, periodReport, ownerReport, worstOffenders, kmReport } from '../src/reports';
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
  it('her gün tüm aktif araçlar beklenir; yıkananlar ve yıkanmayanlar sayılır', () => {
    expect(summarizeDay(vs, { date: '2026-12-22', holiday: false }, visits))
      .toEqual({ date: '2026-12-22', expected: 3, arrived: 2, missing: ['B_NORM'], holiday: false, inService: 0 });
  });
  it('serviste olan araç beklenmez, ayrıca sayılır', () => {
    const inSvc = { ...B, atServiceSince: '2026-12-20' };
    expect(summarizeDay([A, inSvc, C], { date: '2026-12-22', holiday: false }, visits))
      .toEqual({ date: '2026-12-22', expected: 2, arrived: 2, missing: [], holiday: false, inService: 1 });
  });
  it('tatilde sıfırdır', () => {
    expect(summarizeDay(vs, { date: '2026-12-22', holiday: true }, visits))
      .toEqual({ date: '2026-12-22', expected: 0, arrived: 0, missing: [], holiday: true, inService: 0 });
  });
});

const days: DayInfo[] = ['2026-12-22', '2026-12-23'].map((date) => ({ date, holiday: false }));
const pVisits = [...visits, visit('2026-12-23', 'C_NORM')];

describe('periodReport', () => {
  const stats = periodReport(vs, days, pVisits);
  it('araç başına beklenen/gelen/oran (her gün beklenir)', () => {
    expect(stats.find((s) => s.plateNorm === 'A_NORM')).toMatchObject({ expected: 2, arrived: 1, missed: 1, rate: 0.5 });
    expect(stats.find((s) => s.plateNorm === 'C_NORM')).toMatchObject({ expected: 2, arrived: 2, missed: 0, rate: 1 });
  });
  it('oran artan sıralı', () => {
    expect(stats.map((s) => s.plateNorm)).toEqual(['B_NORM', 'A_NORM', 'C_NORM']);
  });
  it('serviste geçen günler beklenmez', () => {
    const inSvc = { ...B, atServicePeriods: [{ from: '2026-12-22', to: '2026-12-22' }] };
    expect(periodReport([inSvc], days, []).find((s) => s.plateNorm === 'B_NORM')).toMatchObject({ expected: 1, missed: 1 });
  });
});

it('ownerReport aynı kişiyi boşluk/harf büyüklüğü fark etmeden gruplar', () => {
  const owners = ownerReport(periodReport(vs, days, pVisits));
  const ali = owners.find((o) => o.ownerName.toLocaleLowerCase('tr') === 'ali veli')!;
  expect(ali).toMatchObject({ vehicles: 2, expected: 4, arrived: 1, missed: 3, rate: 0.25 });
  expect(owners).toHaveLength(2);
});

it('worstOffenders en çok kaçıranları döndürür', () => {
  const w = worstOffenders(periodReport(vs, days, pVisits), 1);
  expect(w.map((s) => s.plateNorm)).toEqual(['B_NORM']);
  expect(worstOffenders(periodReport(vs, days, [...visits, visit('2026-12-29', 'A_NORM'), visit('2026-12-29', 'B_NORM')]), 10)
    .every((s) => s.missed > 0)).toBe(true);
});

describe('kmReport', () => {
  const car = (p: string, owner = 'A') => ({ plateNorm: p, plate: p, ownerName: owner, ownerPhone: '', note: '', washDays: [], active: true, createdDate: '2026-01-01', deactivatedDate: null });
  const vis = (date: string, p: string, km?: number) => ({ date, dayKey: Number(date.replaceAll('-', '')), plateNorm: p, markedAt: new Date(), markedBy: 'u', ...(km !== undefined ? { km } : {}) });
  it('dönemin ilk ve son km sini, yapılan km yi verir; çoktan aza sıralar', () => {
    const r = kmReport([vis('2026-12-08', '34A1', 1000), vis('2026-12-01', '34A1', 500), vis('2026-12-15', '34A1', 1800),
      vis('2026-12-02', '06B2', 20000), vis('2026-12-09', '06B2', 20100), vis('2026-12-03', '35C3')], [car('34A1', 'Ali'), car('06B2')]);
    expect(r).toEqual([
      { plateNorm: '34A1', plate: '34A1', ownerName: 'Ali', firstKm: 500, lastKm: 1800, driven: 1300, readings: 3, lastDate: '2026-12-15' },
      { plateNorm: '06B2', plate: '06B2', ownerName: 'A', firstKm: 20000, lastKm: 20100, driven: 100, readings: 2, lastDate: '2026-12-09' },
    ]);
  });
  it('tek okuma varsa yapılan km 0; silinmiş araç plakasıyla görünür', () => {
    expect(kmReport([vis('2026-12-01', '34ZZ999', 700)], [])).toEqual([
      { plateNorm: '34ZZ999', plate: '34 ZZ 999', ownerName: '', firstKm: 700, lastKm: 700, driven: 0, readings: 1, lastDate: '2026-12-01' },
    ]);
  });
});
