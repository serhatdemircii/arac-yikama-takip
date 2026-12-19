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
