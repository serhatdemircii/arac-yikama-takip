import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Settings } from './Settings';
import { renderWithStore } from '../test-utils';

function first<T>(watch: (cb: (v: T) => void) => () => void): T {
  let got!: T; watch((v) => { got = v; })(); return got;
}

describe('Ayarlar', () => {
  it('yıkama kontrol listesine madde ekler ve siler', async () => {
    const store = await renderWithStore(<Settings />, 'yetkili');
    const user = userEvent.setup();
    const list = () => first<{ checklist: string[] }>((cb) => store.watchSettings(cb)).checklist;
    await user.type(await screen.findByLabelText('Yeni madde'), 'Lastik basıncı');
    await user.click(screen.getByRole('button', { name: 'Madde ekle' }));
    expect(list()).toEqual(['Silecek suyu', 'İçme suyu', 'İç yıkama', 'Dış yıkama', 'Lastik basıncı']);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'İçme suyu maddesini sil' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/İçme suyu/));
    confirm.mockRestore();
    expect(list()).toEqual(['Silecek suyu', 'İç yıkama', 'Dış yıkama', 'Lastik basıncı']);
    await user.type(screen.getByLabelText('Yeni madde'), 'iç yıkama');
    await user.click(screen.getByRole('button', { name: 'Madde ekle' }));
    expect(await screen.findByText('Bu madde zaten var.')).toBeInTheDocument();
    expect(list()).toHaveLength(4);
  });

  it('bakım aralığını ve uyarı mesafesini kaydeder', async () => {
    const store = await renderWithStore(<Settings />, 'yetkili');
    const user = userEvent.setup();
    const aralik = await screen.findByLabelText('Bakım aralığı (km)');
    expect(aralik).toHaveValue('10000');
    await user.clear(aralik); await user.type(aralik, '15000');
    const uyari = screen.getByLabelText('Kaç km kala uyarılsın');
    await user.clear(uyari); await user.type(uyari, '500');
    await user.click(screen.getByRole('button', { name: 'Bakım ayarlarını kaydet' }));
    let s: { serviceIntervalKm?: number; serviceWarnKm?: number } = {};
    store.watchSettings((x) => { s = x; })();
    expect(s).toMatchObject({ serviceIntervalKm: 15000, serviceWarnKm: 500 });
  });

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
    await user.type(screen.getByLabelText('Telefon numarası'), '0533 111 22 33');
    await user.type(screen.getByLabelText('Geçici şifre'), 'gizli123');
    await user.click(screen.getByRole('button', { name: 'Oluştur' }));
    expect((await store.listUsers()).some((u) => u.name === 'Yeni Personel' && u.role === 'staff' && u.phone === '05331112233')).toBe(true);
    expect(await screen.findByText('0533 111 22 33')).toBeInTheDocument();
  });

  it('geçersiz telefon numarasıyla kullanıcı açılmaz', async () => {
    await renderWithStore(<Settings />, 'yetkili');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Kullanıcı ekle' }));
    await user.type(screen.getByLabelText('Ad soyad'), 'X');
    await user.type(screen.getByLabelText('Telefon numarası'), '0212 111 22 33');
    await user.type(screen.getByLabelText('Geçici şifre'), 'gizli123');
    await user.click(screen.getByRole('button', { name: 'Oluştur' }));
    expect(await screen.findByText('Telefon numarası geçersiz.')).toBeInTheDocument();
  });

  it('demoda gün sonu bildirimini hemen gösterir', async () => {
    await renderWithStore(<Settings />, 'yetkili');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Gün sonu bildirimini şimdi dene' }));
    expect(await screen.findByText('Bu hafta 70/100 araç yıkandı, 30 araç kaldı. Bugün 70 araç yıkandı.')).toBeInTheDocument();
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
