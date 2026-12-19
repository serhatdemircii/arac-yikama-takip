import { describe, expect, it } from 'vitest';
import { extractPlates, matchPlate } from '../src/plateOcr';
import type { Vehicle } from '../src/types';

const veh = (plateNorm: string, plate: string): Vehicle => ({
  plateNorm, plate, ownerName: 'X', ownerPhone: '', note: '', washDays: [2],
  active: true, createdDate: '2026-01-01', deactivatedDate: null,
});
const A = veh('34ABC123', '34 ABC 123');
const B = veh('06A1234', '06 A 1234');
const C = veh('35KL55', '35 KL 55');

describe('extractPlates', () => {
  it('TR önekini atlar', () => expect(extractPlates('TR\n34 ABC 123')).toEqual(['34ABC123']));
  it('satıra bölünmüş plakayı birleştirir', () => expect(extractPlates('34 ABC\n123')).toEqual(['34ABC123']));
  it('telefon ve yazılar arasından plakayı bulur', () =>
    expect(extractPlates('OTO YIKAMA 0532 123 45 67\n06 A 1234')).toEqual(['06A1234']));
  it('bitişik yazılmış plaka', () => expect(extractPlates('34ABC123')).toEqual(['34ABC123']));
  it('plaka yoksa boş', () => expect(extractPlates('xyz')).toEqual([]));
  it('karışık okunan plakayı da aday yapar', () => expect(extractPlates('34 A8C 123')).toContain('34A8C123'));
});

describe('matchPlate', () => {
  it('tam eşleşme', () => expect(matchPlate(['34ABC123'], [A, B], [A, B]).vehicle).toBe(A));
  it('harf bölgesinde 8→B düzeltir', () => expect(matchPlate(['34A8C123'], [A, B], [A, B]).vehicle).toBe(A));
  it('il kodunda O→0 düzeltir', () => expect(matchPlate(['O6A1234'], [A, B], [A, B]).vehicle).toBe(B));
  it('bir karakter farkta öneri verir', () => {
    const r = matchPlate(['34ABC124'], [A, B], [A, B]);
    expect(r.vehicle).toBeNull();
    expect(r.near).toEqual([A]);
    expect(r.plate).toBe('34ABC124');
  });
  it('beklenmeyen ama kayıtlı aracı bulur', () => expect(matchPlate(['35KL55'], [A], [A, C]).vehicle).toBe(C));
  it('aday yoksa boş sonuç', () => expect(matchPlate([], [A], [A])).toEqual({ vehicle: null, plate: null, near: [] }));
});

describe('gerçek okuma hataları', () => {
  const J = veh('41JG5557', '41 JG 5557');
  it('TR şeridinden gelen fazladan baş karakter ve J→1 karışıklığında aracı önerir', () => {
    const r = matchPlate(extractPlates('841 1G 5557\n'), [J, A], [J, A]);
    expect(r.vehicle === J || r.near.includes(J)).toBe(true);
  });
  it('fazladan baş karakter tek başına sorun olmaz', () => {
    expect(matchPlate(extractPlates('834 ABC 123'), [A], [A]).vehicle).toBe(A);
  });
});

describe('TR şeridi plakaya yapışık', () => {
  it('başta bitişik TR atılır', () => {
    expect(extractPlates('TR34ABC123')).toContain('34ABC123');
    expect(matchPlate(extractPlates('TR 06A1234'), [A, B], [A, B]).vehicle).toBe(B);
  });
});
