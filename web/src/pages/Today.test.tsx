import { describe, expect, it } from 'vitest';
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
    expect(await screen.findByText('70 / 100 yıkandı')).toBeInTheDocument();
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
    expect(await screen.findByText('71 / 100 yıkandı')).toBeInTheDocument();
    expect(input).toHaveValue('');
  });

  it('bugün yıkama günü olmayan plakada uyarır', async () => {
    const store = await renderWithStore(<Today />);
    await store.saveVehicle({
      plateNorm: '06ZZ999', plate: '06 ZZ 999', ownerName: 'X', ownerPhone: '', note: '',
      washDays: [5], active: true, createdDate: '2026-12-01', deactivatedDate: null,
    });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Plaka yazın'), '06zz999{Enter}');
    expect(await screen.findByText('Bu aracın bugün yıkama günü değil.')).toBeInTheDocument();
    expect(screen.getByText('70 / 100 yıkandı')).toBeInTheDocument();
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
