import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Settings } from './Settings';
import { renderWithStore } from '../test-utils';

function first<T>(watch: (cb: (v: T) => void) => () => void): T {
  let got!: T; watch((v) => { got = v; })(); return got;
}

describe('Ayarlar', () => {
  it('bildirim saatini kaydeder', async () => {
    const store = await renderWithStore(<Settings />, 'yetkili');
    const user = userEvent.setup();
    const input = await screen.findByLabelText('Gün sonu bildirim saati');
    await user.clear(input);
    await user.type(input, '17:30');
    await user.click(screen.getByRole('button', { name: 'Saati kaydet' }));
    expect(first<{ notifyTime: string }>((cb) => store.watchSettings(cb)).notifyTime).toBe('17:30');
  });

  it('tatil günü ekler', async () => {
    const store = await renderWithStore(<Settings />, 'yetkili');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Tatil günü ekle'), '2026-12-31');
    await user.click(screen.getByRole('button', { name: 'Tatil ekle' }));
    expect(await store.listHolidays()).toEqual(['2026-12-31']);
    expect(await screen.findByText(/31 Aralık 2026/)).toBeInTheDocument();
  });

  it('kullanıcı ekler', async () => {
    const store = await renderWithStore(<Settings />, 'yetkili');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Kullanıcı ekle' }));
    await user.type(screen.getByLabelText('Ad soyad'), 'Yeni Personel');
    await user.type(screen.getByLabelText('E-posta'), 'yeni@ornek.com');
    await user.type(screen.getByLabelText('Geçici şifre'), 'gizli123');
    await user.click(screen.getByRole('button', { name: 'Oluştur' }));
    expect((await store.listUsers()).some((u) => u.name === 'Yeni Personel' && u.role === 'staff')).toBe(true);
  });

  it('demoda gün sonu bildirimini hemen gösterir', async () => {
    await renderWithStore(<Settings />, 'yetkili');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Gün sonu bildirimini şimdi dene' }));
    expect(await screen.findByText('Bugün 30 araç yıkamaya gelmedi (70/100 geldi).')).toBeInTheDocument();
  });
});

it('23:45 sonrası bildirim saatini kabul etmez', async () => {
  const store = await renderWithStore(<Settings />, 'yetkili');
  const user = userEvent.setup();
  const input = await screen.findByLabelText('Gün sonu bildirim saati');
  await user.clear(input);
  await user.type(input, '23:50');
  await user.click(screen.getByRole('button', { name: 'Saati kaydet' }));
  expect(await screen.findByText(/en geç 23:45/)).toBeInTheDocument();
  expect(first<{ notifyTime: string }>((cb) => store.watchSettings(cb)).notifyTime).toBe('18:00');
});
