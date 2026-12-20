import { describe, expect, it } from 'vitest';
import { formatPhone, loginEmail, normalizePhone } from '../src/phoneLogin';

describe('telefonla giriş', () => {
  it('Türk cep numarasını her yazılışta aynı biçime getirir', () => {
    for (const p of ['05321112233', '0532 111 22 33', '+90 532 111 22 33', '905321112233', '5321112233', '(0532) 111-22-33']) {
      expect(normalizePhone(p)).toBe('05321112233');
    }
  });
  it('cep olmayan ya da eksik numarayı reddeder', () => {
    for (const p of ['', '0532111223', '02121112233', '053211122334', 'abc']) expect(normalizePhone(p)).toBeNull();
  });
  it('numarayı giriş kimliğine çevirir; e-posta olduğu gibi kalır (küçük harfle)', () => {
    expect(loginEmail('0532 111 22 33')).toBe('905321112233@tel.yikamatakip.app');
    expect(loginEmail(' Patron@Ornek.com ')).toBe('patron@ornek.com');
    expect(loginEmail('12345')).toBeNull();
  });
  it('numarayı okunur yazar', () => {
    expect(formatPhone('05321112233')).toBe('0532 111 22 33');
  });
});
