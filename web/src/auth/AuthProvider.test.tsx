import { describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { createDemoStore } from '../data/demoStore';
import { StoreProvider } from '../data/StoreContext';
import { AuthProvider } from './AuthProvider';

async function mount(as: 'yetkili' | 'personel') {
  const store = createDemoStore(() => new Date('2026-12-22T10:00:00+03:00'));
  const refreshPush = vi.fn(async () => {});
  Object.assign(store, { refreshPush });
  await store.signIn(as, '');
  render(<StoreProvider store={store}><AuthProvider><p>x</p></AuthProvider></StoreProvider>);
  return refreshPush;
}

describe('AuthProvider bildirim jetonu', () => {
  it('yetkili açılışta jetonu yeniler', async () => {
    const refreshPush = await mount('yetkili');
    await waitFor(() => expect(refreshPush).toHaveBeenCalledWith('demo-admin'));
  });
  it('personel için yenilemez', async () => {
    const refreshPush = await mount('personel');
    await new Promise((r) => setTimeout(r, 20));
    expect(refreshPush).not.toHaveBeenCalled();
  });
});
