import { describe, expect, it } from 'vitest';
import { pushSupport } from './push';

const base = { hasNotification: true, hasServiceWorker: true, hasPushManager: true, permission: 'default' as const, isIos: false, isStandalone: false };

describe('pushSupport', () => {
  it('destekli tarayıcıda ok', () => expect(pushSupport(base)).toBe('ok'));
  it('iPhone’da ana ekrana eklenmemişse needs_install', () => expect(pushSupport({ ...base, isIos: true })).toBe('needs_install'));
  it('iPhone’da ana ekrandan açılmışsa ok', () => expect(pushSupport({ ...base, isIos: true, isStandalone: true })).toBe('ok'));
  it('PushManager yoksa unsupported', () => expect(pushSupport({ ...base, hasPushManager: false })).toBe('unsupported'));
  it('izin reddedilmişse denied', () => expect(pushSupport({ ...base, permission: 'denied' })).toBe('denied'));
});
