import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Settings } from './Settings';
import { renderWithStore, TEST_NOW } from '../test-utils';
import { App } from '../App';
import { createDemoStore } from '../data/demoStore';

const DATA = 'data:image/png;base64,QUJD';

describe('FiloWash markası', () => {
  it('giriş ekranında yalnız FiloWash logosu var; eski kurum adı ve logosu görünmez', async () => {
    localStorage.clear();
    const store = createDemoStore(() => TEST_NOW);
    await store.saveLogo!(DATA);
    window.history.pushState({}, '', '/giris');
    render(<App store={store} />);
    expect(await screen.findByRole('img', { name: /^FiloWash/ })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Kurum logosu' })).toBeNull();
    expect(screen.queryByText(/Vakıf Katılım/i)).toBeNull();
  });

  it('üst başlıkta kurum adı yok', async () => {
    localStorage.clear();
    const store = createDemoStore(() => TEST_NOW);
    await store.signIn('yetkili', '');
    window.history.pushState({}, '', '/');
    render(<App store={store} />);
    await screen.findByText('Wash');
    expect(screen.queryByText(/Vakıf Katılım/i)).toBeNull();
  });

  it('Ayarlar\'da kurum logosu yükleme bölümü yok', async () => {
    await renderWithStore(<Settings />, 'yetkili');
    await screen.findByText(/Kullanıcılar|Ayarlar/);
    expect(screen.queryByLabelText('Logo seç')).toBeNull();
  });
});
