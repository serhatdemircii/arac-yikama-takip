import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Vehicle } from '@ayt/shared';
import { Today } from './Today';
import { renderWithStore, completeWashCheck } from '../test-utils';

function firstValue<T>(watch: (cb: (v: T) => void) => () => void): T {
  let got!: T; watch((v) => { got = v; })(); return got;
}

describe('Bugün ekranı', () => {
  it('sayaç yıkanan/beklenen gösterir', async () => {
    await renderWithStore(<Today />);
    expect(await screen.findByText('Bu hafta 70 / 100 yıkandı')).toBeInTheDocument();
    expect(screen.getByText('Toplam 100 araç')).toBeInTheDocument();
    expect(screen.queryByText(/bekleniyor/)).toBeNull();
  });

  it('plakanın bir kısmı yazılınca öneri çıkar, Enter ile işaretlenir', async () => {
    const store = await renderWithStore(<Today />);
    const vs = firstValue<Vehicle[]>((cb) => store.watchVehicles(cb));
    const target = vs[90]; // ilk 70 gelmiş, 90. gelmemiş
    const user = userEvent.setup();
    const input = await screen.findByLabelText('Plaka yazın');
    await user.type(input, target.plateNorm.slice(0, 4).toLowerCase());
    const sug = screen.getByRole('listbox');
    expect(within(sug).getAllByText(target.plate.slice(0, 2), { exact: false }).length).toBeGreaterThan(0);
    await user.clear(input);
    await user.type(input, `${target.plate.toLowerCase()}{Enter}`);
    await completeWashCheck(user);
    expect(await screen.findByText('Bu hafta 71 / 100 yıkandı')).toBeInTheDocument();
    expect(input).toHaveValue('');
  });

  it('yıkama günü ne olursa olsun her aktif araç bugün beklenir', async () => {
    const store = await renderWithStore(<Today />);
    await store.saveVehicle({
      plateNorm: '06ZZ999', plate: '06 ZZ 999', ownerName: 'X', ownerPhone: '', note: '',
      washDays: [5], active: true, createdDate: '2026-12-01', deactivatedDate: null,
    });
    expect(await screen.findByText('Bu hafta 70 / 101 yıkandı')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Plaka yazın'), '06zz999{Enter}');
    await completeWashCheck(user);
    expect(await screen.findByText('Bu hafta 71 / 101 yıkandı')).toBeInTheDocument();
  });

  it('serviste olan plakada uyarır, sayılara katmaz', async () => {
    const store = await renderWithStore(<Today />);
    await store.saveVehicle({
      plateNorm: '06ZZ999', plate: '06 ZZ 999', ownerName: 'X', ownerPhone: '', note: '',
      washDays: [], active: true, createdDate: '2026-12-01', deactivatedDate: null, atServiceSince: '2026-12-20',
    });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Plaka yazın'), '06zz999{Enter}');
    expect(await screen.findByText('Bu araç serviste.')).toBeInTheDocument();
    expect(screen.getByText('Bu hafta 70 / 100 yıkandı')).toBeInTheDocument();
    expect(screen.getByText('1 serviste')).toBeInTheDocument();
    expect(screen.getByText('Toplam 100 araç (serviste olanlar hariç)')).toBeInTheDocument();
  });

  it('kayıtlı olmayan plakada uyarır', async () => {
    await renderWithStore(<Today />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Plaka yazın'), '81zzz99{Enter}');
    expect(await screen.findByText('Bu plaka kayıtlı değil.')).toBeInTheDocument();
  });

  it('tatil gününde bilgi gösterir', async () => {
    const store = await renderWithStore(<Today />);
    await store.setHoliday('2026-12-22', true);
    expect(await screen.findByText('Bugün tatil olarak işaretli.')).toBeInTheDocument();
  });
});

describe('Serviste', () => {
  it('yönetici aracı servise gönderir; serviste sekmesinde görür ve servisten döndürür', async () => {
    const store = await renderWithStore(<Today />, 'yetkili');
    const vs = firstValue<Vehicle[]>((cb) => store.watchVehicles(cb));
    const target = vs[90];
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(await screen.findByRole('button', { name: `${target.plate} servise gönder` }));
    expect(confirm).toHaveBeenCalled();
    confirm.mockRestore();
    expect(await screen.findByText('Bu hafta 70 / 99 yıkandı')).toBeInTheDocument();
    expect(screen.getByText('1 serviste')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Serviste (1)' }));
    expect(screen.getByText(target.plate)).toBeInTheDocument();
    expect(screen.getByText('Bugün servise gitti')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: `${target.plate} servisten döndü` }));
    expect(await screen.findByText('Bu hafta 70 / 100 yıkandı')).toBeInTheDocument();
    expect(screen.queryByText('1 serviste')).toBeNull();
  });

  it('kaç gündür serviste olduğunu yazar', async () => {
    const store = await renderWithStore(<Today />, 'yetkili');
    const vs = firstValue<Vehicle[]>((cb) => store.watchVehicles(cb));
    await store.saveVehicle({ ...vs[90], atServiceSince: '2026-12-19' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Serviste (1)' }));
    expect(screen.getByText('3 gündür serviste')).toBeInTheDocument();
  });

  it('personel servise gönderemez, serviste sekmesini görmez', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    const vs = firstValue<Vehicle[]>((cb) => store.watchVehicles(cb));
    await store.saveVehicle({ ...vs[91], atServiceSince: '2026-12-21' });
    expect(await screen.findByText('1 serviste')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /servise gönder/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Serviste/ })).toBeNull();
    expect(screen.queryByText(vs[91].plate)).toBeNull();
  });
});

describe('Bugün ekranı hatalar', () => {
  it('işaretleme başarısız olursa kullanıcıya söyler', async () => {
    const store = await renderWithStore(<Today />);
    store.markArrived = async () => { throw new Error('denied'); };
    const vs = firstValue<Vehicle[]>((cb) => store.watchVehicles(cb));
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Plaka yazın'), `${vs[90].plateNorm}{Enter}`);
    await completeWashCheck(user);
    expect(await screen.findByText(/kaydedilemedi/)).toBeInTheDocument();
  });
});
