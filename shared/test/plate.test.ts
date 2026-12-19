import { describe, it, expect } from 'vitest';
import { normalizePlate, formatPlate, isValidPlate } from '../src/plate';

describe('normalizePlate', () => {
  it('boşluk ve tireyi siler, büyük harf yapar', () => {
    expect(normalizePlate(' 34 abc 123 ')).toBe('34ABC123');
    expect(normalizePlate('34-abc-123')).toBe('34ABC123');
  });
  it('Türkçe büyük harf kuralını uygular', () => {
    expect(normalizePlate('06 çğ 01')).toBe('06ÇĞ01');
    expect(normalizePlate('35 i 1234')).toBe('35İ1234');
  });
});

describe('formatPlate', () => {
  it('il / harf / rakam gruplarını boşlukla ayırır', () => {
    expect(formatPlate('34ABC123')).toBe('34 ABC 123');
  });
  it('geçersizse olduğu gibi döndürür', () => {
    expect(formatPlate('6A1234')).toBe('6A1234');
  });
});

describe('isValidPlate', () => {
  it('geçerli plakaları kabul eder', () => {
    expect(isValidPlate('34ABC123')).toBe(true);
    expect(isValidPlate('01A1234')).toBe(true);
  });
  it('il kodu 01–81 dışını reddeder', () => expect(isValidPlate('82AB123')).toBe(false));
  it('1–3 harf dışını reddeder', () => expect(isValidPlate('34ABCD12')).toBe(false));
  it('2–4 rakam dışını reddeder', () => expect(isValidPlate('34AB1')).toBe(false));
});
