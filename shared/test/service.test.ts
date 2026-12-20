import { describe, expect, it } from 'vitest';
import { serviceMessage, serviceStatus, shouldNotify } from '../src/service';

const cfg = { intervalKm: 10000, warnKm: 1000 };

describe('bakım durumu', () => {
  it('son bakım km girilmemişse takip yok', () => {
    expect(serviceStatus({}, 50000, cfg)).toEqual({ state: 'none' });
  });
  it('uzaksa ok, uyarı mesafesine girince soon, bakım km gelince due', () => {
    expect(serviceStatus({ lastServiceKm: 40000 }, 48999, cfg)).toEqual({ state: 'ok', nextKm: 50000, remaining: 1001 });
    expect(serviceStatus({ lastServiceKm: 40000 }, 49000, cfg)).toEqual({ state: 'soon', nextKm: 50000, remaining: 1000 });
    expect(serviceStatus({ lastServiceKm: 40000 }, 50000, cfg)).toEqual({ state: 'due', nextKm: 50000, remaining: 0 });
    expect(serviceStatus({ lastServiceKm: 40000 }, 50300, cfg).state).toBe('due');
  });
  it('araca özel aralık ortak aralığın yerine geçer', () => {
    expect(serviceStatus({ lastServiceKm: 40000, serviceIntervalKm: 15000 }, 50000, cfg)).toEqual({ state: 'ok', nextKm: 55000, remaining: 5000 });
  });
  it('km hiç okunmamışsa son bakımdan sayar', () => {
    expect(serviceStatus({ lastServiceKm: 40000 }, null, cfg)).toEqual({ state: 'ok', nextKm: 50000, remaining: 10000 });
  });
});

describe('bildirim tekrarı', () => {
  it('ilk kez soon/due olunca bildirir, ok iken bildirmez', () => {
    expect(shouldNotify(undefined, { state: 'soon', nextKm: 50000 })).toBe(true);
    expect(shouldNotify(undefined, { state: 'ok', nextKm: 50000 })).toBe(false);
    expect(shouldNotify(undefined, { state: 'none' })).toBe(false);
  });
  it('aynı eşiği tekrar bildirmez; soon → due bildirir', () => {
    expect(shouldNotify({ nextKm: 50000, level: 'soon' }, { state: 'soon', nextKm: 50000 })).toBe(false);
    expect(shouldNotify({ nextKm: 50000, level: 'due' }, { state: 'due', nextKm: 50000 })).toBe(false);
    expect(shouldNotify({ nextKm: 50000, level: 'soon' }, { state: 'due', nextKm: 50000 })).toBe(true);
  });
  it('bakım yapılınca (sonraki km değişince) yeniden bildirir', () => {
    expect(shouldNotify({ nextKm: 50000, level: 'due' }, { state: 'soon', nextKm: 60000 })).toBe(true);
  });
});

describe('bildirim metni', () => {
  it('kalan km ya da bakım zamanı', () => {
    expect(serviceMessage('34 ABC 123', { state: 'soon', remaining: 1000 })).toBe('34 ABC 123: bakıma 1.000 km kaldı');
    expect(serviceMessage('34 ABC 123', { state: 'due', remaining: -20 })).toBe('34 ABC 123: bakım zamanı geldi');
  });
});
