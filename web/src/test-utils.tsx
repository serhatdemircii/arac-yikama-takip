import type { ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider';
import { createDemoStore } from './data/demoStore';
import { StoreProvider } from './data/StoreContext';

export const TEST_NOW = new Date('2026-12-22T10:00:00+03:00'); // Salı

export async function renderWithStore(ui: ReactNode, as: 'yetkili' | 'personel' = 'personel', path = '/') {
  const store = createDemoStore(() => TEST_NOW);
  await store.signIn(as, '');
  render(
    <StoreProvider store={store}>
      <AuthProvider><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></AuthProvider>
    </StoreProvider>,
  );
  return store;
}

/** Yıkama kontrol ekranında tüm maddeleri işaretleyip km yazar ve tamamlar */
export async function completeWashCheck(user: { click(e: Element): Promise<void>; type(e: Element, t: string): Promise<void> }, km = '1000') {
  const { screen, within } = await import('@testing-library/react');
  const dialog = await screen.findByRole('dialog', { name: 'Yıkama kontrolü' });
  for (const box of within(dialog).queryAllByRole('checkbox')) await user.click(box);
  await user.type(within(dialog).getByLabelText('Kilometre'), km);
  const photo = within(dialog).queryByLabelText('Yıkanmış aracın fotoğrafını çek');
  if (photo) {
    await (user as unknown as { upload(e: Element, f: File): Promise<void> }).upload(photo, new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    await within(dialog).findByAltText('Yıkanmış araç');
  }
  await user.click(within(dialog).getByRole('button', { name: 'Yıkamayı tamamla' }));
}
