import { describe, expect, it } from 'vitest';
import { parseServiceAccount } from '../src/gunSonu';

describe('gün sonu betiği: hizmet hesabı', () => {
  it('gizli yoksa null döner (iş akışı sessizce atlar)', () => {
    expect(parseServiceAccount(undefined)).toBeNull();
    expect(parseServiceAccount('  ')).toBeNull();
  });
  it('geçersiz JSON anlaşılır hata verir, içeriği iletide göstermez', () => {
    expect(() => parseServiceAccount('gizli-deger{')).toThrow(/FIREBASE_SERVICE_ACCOUNT geçersiz/);
    try { parseServiceAccount('gizli-deger{'); } catch (e) { expect(String(e)).not.toContain('gizli-deger'); }
  });
  it('proje kimliği olmayan JSON reddedilir', () => {
    expect(() => parseServiceAccount('{"a":1}')).toThrow(/project_id/);
  });
  it('geçerli hesabı ve proje kimliğini döner', () => {
    expect(parseServiceAccount('{"project_id":"p1","client_email":"x@y","private_key":"k"}')).toMatchObject({ project_id: 'p1' });
  });
});
