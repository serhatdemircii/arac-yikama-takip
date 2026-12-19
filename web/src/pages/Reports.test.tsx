import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Reports } from './Reports';
import { renderWithStore } from '../test-utils';

describe('Raporlar', () => {
  it('günlük listede bugünü gösterir', async () => {
    await renderWithStore(<Reports />, 'yetkili');
    const row = await screen.findByRole('row', { name: /22 Ara/ });
    expect(within(row).getByText('100')).toBeInTheDocument();
    expect(within(row).getByText('70')).toBeInTheDocument();
    expect(within(row).getByText('30')).toBeInTheDocument();
  });

  it('sık aksatanlar sekmesi en çok kaçıranı listeler', async () => {
    await renderWithStore(<Reports />, 'yetkili');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Sık aksatanlar' }));
    const rows = screen.getAllByRole('row');
    expect(rows.length).toBeGreaterThan(1);
  });

  it('kişiye göre sekmesi kişi adlarını gösterir', async () => {
    await renderWithStore(<Reports />, 'yetkili');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Kişiler' }));
    expect(screen.getByRole('columnheader', { name: 'Kişi' })).toBeInTheDocument();
  });
});

it('tarih alanı temizlenince uygulama çökmez', async () => {
  await renderWithStore(<Reports />, 'yetkili');
  const user = userEvent.setup();
  const from = await screen.findByLabelText('Başlangıç');
  await user.clear(from);
  expect(screen.getByText('Toplam yıkanma oranı')).toBeInTheDocument();
});

it('personel sekmesi her yıkayanın sayısını gösterir', async () => {
  await renderWithStore(<Reports />, 'yetkili');
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Personel' }));
  expect(screen.getByRole('columnheader', { name: 'Yıkadığı' })).toBeInTheDocument();
  expect(screen.getByRole('row', { name: /Mehmet Usta/ })).toBeInTheDocument();
});
