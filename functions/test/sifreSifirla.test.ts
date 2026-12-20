import { describe, expect, it } from 'vitest';
import { resetTarget, tempPassword } from '../src/sifreSifirla';

describe('şifre sıfırlama', () => {
  it('telefon numarasını hesap kimliğine çevirir, geçersizi reddeder', () => {
    expect(resetTarget('0533 111 22 33')).toBe('905331112233@tel.yikamatakip.app');
    expect(() => resetTarget('0212 111')).toThrow('Telefon numarası geçersiz.');
  });
  it('geçici şifre 6 haneli rakamdır ve her seferinde değişir', () => {
    const a = tempPassword(); const b = tempPassword();
    expect(a).toMatch(/^\d{6}$/);
    expect(new Set(Array.from({ length: 20 }, tempPassword)).size).toBeGreaterThan(1);
    expect(b).toMatch(/^\d{6}$/);
  });
});
