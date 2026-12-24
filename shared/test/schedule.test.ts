import { describe, it, expect } from 'vitest';
import { istanbulDate, dayKeyOf, weekdayOf, isExpected, expectedVehicles, datesBetween, reactivate, mergeInto, weekStart, isInService, sendToService, returnFromService } from '../src/schedule';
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
  it('her gün beklenir (yıkama günü dikkate alınmaz)', () => {
    expect(isExpected(v, '2026-12-22')).toBe(true);
    expect(isExpected(v, '2026-12-23')).toBe(true);
    expect(isExpected({ ...v, washDays: [] }, '2026-12-24')).toBe(true);
  });
  it('eklendiği gün beklenir', () => expect(isExpected({ ...v, createdDate: '2026-12-23' }, '2026-12-23')).toBe(true));
  it('eklendiği günden önce beklenmez', () =>
    expect(isExpected({ ...v, createdDate: '2026-12-23' }, '2026-12-22')).toBe(false));
  it('pasife alındığı gün ve sonrası beklenmez', () =>
    expect(isExpected({ ...v, active: false, deactivatedDate: '2026-12-22' }, '2026-12-22')).toBe(false));
  it('pasife alınmadan önceki günlerde beklenir', () =>
    expect(isExpected({ ...v, active: false, deactivatedDate: '2026-12-23' }, '2026-12-22')).toBe(true));
});

describe('expectedVehicles', () => {
  it('tatilde kimse beklenmez', () => expect(expectedVehicles([v], { date: '2026-12-22', holiday: true })).toEqual([]));
  it('normal günde aktif araçlar', () => expect(expectedVehicles([v], { date: '2026-12-22', holiday: false })).toEqual([v]));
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

describe('serviste', () => {
  const inSvc = sendToService(v, '2026-12-20');
  it('servise gönderilen araç o gün ve sonrasında beklenmez', () => {
    expect(inSvc.atServiceSince).toBe('2026-12-20');
    expect(isExpected(inSvc, '2026-12-20')).toBe(false);
    expect(isExpected(inSvc, '2026-12-25')).toBe(false);
    expect(isInService(inSvc, '2026-12-25')).toBe(true);
  });
  it('servise gitmeden önceki günlerde beklenir', () => {
    expect(isExpected(inSvc, '2026-12-19')).toBe(true);
    expect(isInService(inSvc, '2026-12-19')).toBe(false);
  });
  it('servisten dönen araç bugünden itibaren beklenir, servis dönemi saklanır', () => {
    const back = returnFromService(inSvc, '2026-12-22');
    expect(back.atServiceSince).toBeUndefined();
    expect(back.atServicePeriods).toEqual([{ from: '2026-12-20', to: '2026-12-21' }]);
    expect(isExpected(back, '2026-12-21')).toBe(false);
    expect(isInService(back, '2026-12-21')).toBe(true);
    expect(isExpected(back, '2026-12-22')).toBe(true);
    expect(isExpected(back, '2026-12-19')).toBe(true);
  });
  it('aynı gün dönen araç için boş dönem eklenmez', () => {
    const back = returnFromService(sendToService(v, '2026-12-22'), '2026-12-22');
    expect(back.atServicePeriods ?? []).toEqual([]);
    expect(isExpected(back, '2026-12-22')).toBe(true);
  });
});

describe('weekStart: hafta pazartesi başlar', () => {
  it('pazartesi kendisi, salı ve pazar bir önceki pazartesi', () => {
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
    expect(weekStart('2026-12-22')).toBe('2026-12-21');
    expect(weekStart('2026-12-27')).toBe('2026-12-21');
    expect(weekStart('2026-12-28')).toBe('2026-12-28');
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
  });
});

it('mergeInto: hedef kalır, boş bilgileri eskiden alır, eski aktifse hedef aktifleşir', () => {
  const old = { plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'Ali', ownerPhone: '0555', washDays: [], note: 'not', active: true, createdDate: '2026-01-01', deactivatedDate: null };
  const target = { ...old, plateNorm: '34ABC128', plate: '34 ABC 128', ownerName: '', ownerPhone: '0533', note: '', active: false, deactivatedDate: '2026-12-01' };
  const m = mergeInto(old, target, '2026-12-22');
  expect(m).toMatchObject({ plateNorm: '34ABC128', ownerName: 'Ali', ownerPhone: '0533', note: 'not', active: true, deactivatedDate: null });
  expect(mergeInto({ ...old, active: false }, target, '2026-12-22').active).toBe(false);
});
