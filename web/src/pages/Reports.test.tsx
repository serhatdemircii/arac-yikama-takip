import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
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
  expect(screen.getByText('Haftalık yıkanma oranı')).toBeInTheDocument();
});

it('personel sekmesi her yıkayanın sayısını gösterir', async () => {
  await renderWithStore(<Reports />, 'yetkili');
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Personel' }));
  expect(screen.getByRole('columnheader', { name: 'Yıkadığı' })).toBeInTheDocument();
  expect(screen.getByRole('row', { name: /Mehmet Usta/ })).toBeInTheDocument();
  // yetkililer yıkamacı değildir: hiç yıkamadıysa personel raporunda satırı olmaz
  await waitFor(() => expect(screen.queryByRole('row', { name: /Demo Yetkili/ })).toBeNull());
});

it('Km sekmesi araç başına ilk/son km ve yapılan km yi gösterir', async () => {
  const store = await renderWithStore(<Reports />, 'yetkili');
  await store.markArrived('2026-12-01', '34KM111', 'u', { uid: 'u', name: 'Ali' }, { km: 10000, checks: [] });
  await store.markArrived('2026-12-15', '34KM111', 'u', { uid: 'u', name: 'Ali' }, { km: 11250, checks: [] });
  const user = userEvent.setup();
  // rapor verisi açılışta bir kez yüklenir: aralığı değiştirip geri dönerek yeniden yüklet
  await user.click(await screen.findByRole('button', { name: 'Geçen ay' }));
  await user.click(screen.getByRole('button', { name: 'Bu ay' }));
  await user.click(await screen.findByRole('button', { name: 'Km' }));
  const row = (await screen.findByText('34 KM 111')).closest('tr')!;
  expect(within(row).getByText('10.000')).toBeInTheDocument();
  expect(within(row).getByText('11.250')).toBeInTheDocument();
  expect(within(row).getByText('1.250')).toBeInTheDocument();
});
