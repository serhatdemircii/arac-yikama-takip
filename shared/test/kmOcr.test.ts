import { describe, expect, it } from 'vitest';
import { extractKm } from '../src/kmOcr';

describe('fotoğraftaki kilometreyi bulma', () => {
  it('binlik ayraçlı ve düz sayıları okur', () => {
    expect(extractKm('ODO 85.400 km')).toBe(85400);
    expect(extractKm('85 400')).toBe(85400);
    expect(extractKm('123456')).toBe(123456);
  });
  it('birden çok sayı varsa en uzununu alır (günlük km, saat gibi kısa sayılar elenir)', () => {
    expect(extractKm('TRIP 12.3\n123456')).toBe(123456);
    expect(extractKm('14:35  ODO 98765 km  21°C')).toBe(98765);
  });
  it('sayı yoksa ya da çok uzunsa null', () => {
    expect(extractKm('abc')).toBeNull();
    expect(extractKm('12345678')).toBeNull();
  });
});
