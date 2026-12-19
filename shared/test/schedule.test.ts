import { describe, it, expect } from 'vitest';
import { istanbulDate, dayKeyOf, weekdayOf, isExpected, expectedVehicles, datesBetween, reactivate } from '../src/schedule';
import type { Vehicle } from '../src/types';

const v: Vehicle = {
  plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'Ali', ownerPhone: '', note: '',
  washDays: [2], active: true, createdDate: '2026-12-01', deactivatedDate: null,
};

describe('istanbulDate', () => {
  it('UTC 20:59 İstanbul’da aynı gün', () => expect(istanbulDate(new Date('2026-12-21T20:59:00Z'))).toBe('2026-12-21'));
  it('UTC 21:30 İstanbul’da ertesi gün', () => expect(istanbulDate(new Date('2026-12-21T21:30:00Z'))).toBe('2026-12-22'));
});

it('dayKeyOf', () => expect(dayKeyOf('2026-12-22')).toBe(20261222));
it('weekdayOf: 2026-12-22 Salı', () => expect(weekdayOf('2026-12-22')).toBe(2));

describe('isExpected', () => {
  it('yıkama gününde beklenir', () => expect(isExpected(v, '2026-12-22')).toBe(true));
  it('başka günde beklenmez', () => expect(isExpected(v, '2026-12-23')).toBe(false));
  it('eklendikten sonraki yıkama gününde beklenir', () => expect(isExpected({ ...v, createdDate: '2026-12-23' }, '2026-12-29')).toBe(true));
  it('eklendiği günden önceki yıkama gününde beklenmez', () =>
    expect(isExpected({ ...v, createdDate: '2026-12-23' }, '2026-12-22')).toBe(false));
  it('pasife alındığı gün ve sonrası beklenmez', () =>
    expect(isExpected({ ...v, active: false, deactivatedDate: '2026-12-22' }, '2026-12-22')).toBe(false));
  it('pasife alınmadan önceki günlerde beklenir', () =>
    expect(isExpected({ ...v, active: false, deactivatedDate: '2026-12-23' }, '2026-12-22')).toBe(true));
});

describe('expectedVehicles', () => {
  it('tatilde kimse beklenmez', () => expect(expectedVehicles([v], { date: '2026-12-22', holiday: true })).toEqual([]));
  it('normal günde yıkama günü olanlar', () => expect(expectedVehicles([v], { date: '2026-12-22', holiday: false })).toEqual([v]));
});

it('datesBetween yıl geçişinde iki uç dahil', () =>
  expect(datesBetween('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']));

describe('pasif dönemler', () => {
  const back = { ...v, inactivePeriods: [{ from: '2026-12-08', to: '2026-12-21' }] };
  it('yeniden aktif edilen araç pasif olduğu günlerde beklenmez', () => {
    expect(isExpected(back, '2026-12-08')).toBe(false);
    expect(isExpected(back, '2026-12-15')).toBe(false);
  });
  it('pasif dönemden önce ve sonra beklenir', () => {
    expect(isExpected(back, '2026-12-01')).toBe(true);
    expect(isExpected(back, '2026-12-22')).toBe(true);
  });
});

it('reactivate: pasif dönemi kaydeder', () => {
  const off = { ...v, active: false, deactivatedDate: '2026-12-08' };
  const on = reactivate(off, '2026-12-22');
  expect(on).toMatchObject({ active: true, deactivatedDate: null, inactivePeriods: [{ from: '2026-12-08', to: '2026-12-21' }] });
  expect(isExpected(on, '2026-12-15')).toBe(false);
});
