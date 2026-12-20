import { describe, expect, it } from 'vitest';
import { checkNewPassword, chooseAdmin, pickAdminToBind, resetTarget } from '../src/sifreSifirla';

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

describe('e-postayla açılmış yönetici hesabını numaraya bağlama', () => {
  it('telefonla açılmamış tek yöneticiyi seçer', () => {
    expect(pickAdminToBind([
      { uid: 'a', email: 'patron@firma.com' },
      { uid: 'b', email: '905331112233@tel.yikamatakip.app' },
    ])).toBe('a');
  });
  it('böyle yönetici yoksa ya da birden çoksa durur', () => {
    expect(() => pickAdminToBind([{ uid: 'b', email: '905331112233@tel.yikamatakip.app' }])).toThrow('e-postayla açılmış yönetici hesabı bulunamadı');
    expect(() => pickAdminToBind([{ uid: 'a', email: 'x@y.com' }, { uid: 'c', email: 'z@y.com' }])).toThrow('birden çok');
  });
});

describe('bağlanacak yönetici hesabını seçme', () => {
  it('tek yönetici varsa (başka numarayla açılmış olsa da) onu seçer', () => {
    expect(chooseAdmin([{ uid: 'a', email: '905331112233@tel.yikamatakip.app' }], null)).toEqual({ uid: 'a', needsDoc: false });
  });
  it('yönetici kaydı hiç yoksa ilk kurulumda açılan hesabı seçer ve kaydını oluşturur', () => {
    expect(chooseAdmin([], 'k')).toEqual({ uid: 'k', needsDoc: true });
  });
  it('ne yönetici ne ilk kurulum hesabı varsa durur', () => {
    expect(() => chooseAdmin([], null)).toThrow('Yönetici hesabı bulunamadı');
  });
  it('birden çok yönetici varsa e-postayla açılmış tekini seçer', () => {
    expect(chooseAdmin([{ uid: 'a', email: 'x@y.com' }, { uid: 'b', email: '905331112233@tel.yikamatakip.app' }], null)).toEqual({ uid: 'a', needsDoc: false });
  });
});
