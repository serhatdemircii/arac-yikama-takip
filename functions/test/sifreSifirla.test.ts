import { describe, expect, it } from 'vitest';
import { checkNewPassword, resetTarget } from '../src/sifreSifirla';

describe('şifre sıfırlama', () => {
  it('telefon numarasını hesap kimliğine çevirir, geçersizi reddeder', () => {
    expect(resetTarget('0533 111 22 33')).toBe('905331112233@tel.yikamatakip.app');
    expect(() => resetTarget('0212 111')).toThrow('Telefon numarası geçersiz.');
  });
  it('yeni şifre gizliden gelir; yoksa ya da 6 karakterden kısaysa durur', () => {
    expect(() => checkNewPassword(undefined)).toThrow('YENI_SIFRE gizlisi yok');
    expect(() => checkNewPassword('12345')).toThrow('en az 6 karakter');
    expect(checkNewPassword('  gizli123  ')).toBe('gizli123');
  });
});
