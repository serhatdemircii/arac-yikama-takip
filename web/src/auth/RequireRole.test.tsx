import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createDemoStore } from '../data/demoStore';
import { StoreProvider } from '../data/StoreContext';
import { AuthProvider } from './AuthProvider';
import { RequireRole } from './RequireRole';

async function renderAt(path: string, as: 'yetkili' | 'personel' | null) {
  const store = createDemoStore(() => new Date('2026-12-22T10:00:00+03:00'));
  if (as) await store.signIn(as, '');
  render(
    <StoreProvider store={store}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/giris" element={<p>giriş sayfası</p>} />
            <Route path="/raporlar" element={<RequireRole role="admin"><p>rapor içeriği</p></RequireRole>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </StoreProvider>,
  );
}

describe('RequireRole', () => {
  it('personele yetki yok mesajı gösterir', async () => {
    await renderAt('/raporlar', 'personel');
    expect(await screen.findByText('Bu sayfayı görme yetkiniz yok.')).toBeInTheDocument();
    expect(screen.queryByText('rapor içeriği')).toBeNull();
  });
  it('yetkiliye içeriği gösterir', async () => {
    await renderAt('/raporlar', 'yetkili');
    expect(await screen.findByText('rapor içeriği')).toBeInTheDocument();
  });
  it('oturum yoksa girişe yönlendirir', async () => {
    await renderAt('/raporlar', null);
    expect(await screen.findByText('giriş sayfası')).toBeInTheDocument();
  });
});
