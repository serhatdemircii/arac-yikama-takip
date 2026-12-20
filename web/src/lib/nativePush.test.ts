import { describe, expect, it, vi } from 'vitest';
import { startPush, type PushApi } from './nativePush';

function fakeApi(perm: 'granted' | 'denied' = 'granted') {
  const handlers: Record<string, (x: unknown) => void> = {};
  const api: PushApi = {
    checkPermissions: vi.fn(async () => ({ receive: 'prompt' })),
    requestPermissions: vi.fn(async () => ({ receive: perm })),
    register: vi.fn(async () => {}),
    addListener: vi.fn(async (ev: string, cb: (x: never) => void) => { handlers[ev] = cb as (x: unknown) => void; return { remove: async () => {} }; }),
  };
  return { api, fire: (ev: string, x: unknown) => handlers[ev]?.(x) };
}

describe('telefon bildirimi', () => {
  it('izin verilince kaydolur, jetonu kaydeder; bildirime dokununca ilgili sayfayı açar', async () => {
    const { api, fire } = fakeApi();
    const saveToken = vi.fn(async () => {});
    const navigate = vi.fn();
    await startPush({ api, saveToken, navigate });
    expect(api.register).toHaveBeenCalled();
    fire('registration', { value: 'tok-1' });
    expect(saveToken).toHaveBeenCalledWith('tok-1');
    fire('pushNotificationActionPerformed', { notification: { data: { url: '/gun/2026-12-22' } } });
    expect(navigate).toHaveBeenCalledWith('/gun/2026-12-22');
  });

  it('izin verilmezse kaydolmaz', async () => {
    const { api } = fakeApi('denied');
    await startPush({ api, saveToken: vi.fn(), navigate: vi.fn() });
    expect(api.register).not.toHaveBeenCalled();
  });

  it('bildirimdeki adres uygulama içi değilse yönlendirmez', async () => {
    const { api, fire } = fakeApi();
    const navigate = vi.fn();
    await startPush({ api, saveToken: vi.fn(async () => {}), navigate });
    fire('pushNotificationActionPerformed', { notification: { data: { url: 'https://kotu.example' } } });
    expect(navigate).not.toHaveBeenCalled();
  });
});
