// Telefon numarasıyla giriş: Firebase hesabı numaradan türetilen bir kimlikle açılır (SMS yok, ücretsiz).
export const PHONE_LOGIN_DOMAIN = 'tel.yikamatakip.app';

/** Türk cep numarasını 05XXXXXXXXX biçimine getirir; değilse null. */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('90')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d.length === 10 && d.startsWith('5') ? `0${d}` : null;
}

/** Girişte yazılanı Firebase kimliğine çevirir: e-posta aynen, cep numarası türetilmiş kimlik. */
export function loginEmail(input: string): string | null {
  const t = input.trim();
  if (t.includes('@')) return t.toLowerCase();
  const p = normalizePhone(t);
  return p ? `9${p}@${PHONE_LOGIN_DOMAIN}` : null;
}

export function formatPhone(p: string): string {
  return `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7, 9)} ${p.slice(9)}`;
}
