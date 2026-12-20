import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Settings } from './Settings';
import { renderWithStore } from '../test-utils';
import { App } from '../App';
import { createDemoStore } from '../data/demoStore';
import { TEST_NOW } from '../test-utils';
import { fitSize } from '../lib/logoImage';

const DATA = 'data:image/png;base64,QUJD';
vi.mock('../lib/logoImage', async (orig) => ({ ...(await orig<typeof import('../lib/logoImage')>()), shrinkImage: vi.fn(async () => DATA) }));

describe('Kurum logosu', () => {
  it('logo boyutu en uzun kenar sınırına oranla küçülür, küçük resim büyütülmez', () => {
    expect(fitSize(2000, 1000, 512)).toEqual({ w: 512, h: 256 });
    expect(fitSize(300, 600, 512)).toEqual({ w: 256, h: 512 });
    expect(fitSize(100, 50, 512)).toEqual({ w: 100, h: 50 });
  });

  it('yönetici Ayarlar\'dan logo yükler ve kaldırır', async () => {
    const store = await renderWithStore(<Settings />, 'yetkili');
    const user = userEvent.setup();
    await user.upload(await screen.findByLabelText('Logo seç'), new File(['x'], 'logo.png', { type: 'image/png' }));
    expect(await screen.findByRole('img', { name: 'Kurum logosu' })).toHaveAttribute('src', DATA);
    let saved: string | null = 'yok';
    store.watchLogo!((d) => { saved = d; })();
    expect(saved).toBe(DATA);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Logoyu kaldır' }));
    await vi.waitFor(() => expect(screen.queryByRole('img', { name: 'Kurum logosu' })).not.toBeInTheDocument());
  });

  it('personel logo bölümünü görmez', async () => {
    await renderWithStore(<Settings />, 'personel');
    expect(screen.queryByLabelText('Logo seç')).not.toBeInTheDocument();
  });

  it('logo varsa giriş ekranında görünür', async () => {
    localStorage.clear();
    const store = createDemoStore(() => TEST_NOW);
    await store.saveLogo!(DATA);
    window.history.pushState({}, '', '/giris');
    render(<App store={store} />);
    expect(await screen.findByRole('img', { name: 'Kurum logosu' })).toHaveAttribute('src', DATA);
  });
});
