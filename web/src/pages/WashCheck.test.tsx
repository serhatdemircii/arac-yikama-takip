import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Vehicle, Visit } from '@ayt/shared';
import { App } from '../App';
import { createLocalStore, memoryPersist } from '../data/localStore';
import type { DataStore } from '../data/store';
import { TEST_NOW } from '../test-utils';

const car: Vehicle = {
  plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'Ayşe', ownerPhone: '', note: '',
  washDays: [2], active: true, createdDate: '2026-12-01', deactivatedDate: null, // 22.12.2026 Salı
};
const TODAY = '2026-12-22';
const CHECKS = ['Silecek suyu', 'İçme suyu', 'İç yıkama', 'Dış yıkama'];

function last<T>(watch: (cb: (v: T) => void) => () => void): T {
  let got!: T; watch((v) => { got = v; })(); return got;
}
const visits = (s: DataStore, date = TODAY) => last<Visit[]>((cb) => s.watchVisits(date, cb));

async function tablet(prepare?: (s: DataStore) => Promise<void>, ocr: (b: Blob) => Promise<string> = async () => '') {
  const store = await createLocalStore({ persist: memoryPersist(), clock: () => TEST_NOW, ocr });
  await store.setPin!('2468');
  await store.saveVehicle(car);
  await store.saveWasher!({ name: 'Ali', active: true });
  await store.setCurrentWasher!(last<{ uid: string }[]>((cb) => store.watchWashers(cb))[0].uid);
  store.lock!();
  if (prepare) await prepare(store);
  render(<App store={store} />);
  const user = userEvent.setup();
  await screen.findByRole('heading', { name: 'Bugün' });
  return { store, user };
}

async function openCheck(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Plaka yazın'), '34ABC123{Enter}');
  return screen.findByRole('dialog', { name: 'Yıkama kontrolü' });
}

beforeEach(() => { window.history.pushState({}, '', '/'); });

describe('Yıkama kontrolü', () => {
  it('tüm maddeler işaretlenip km girilmeden yıkama tamamlanamaz; tamamlanınca km ve maddeler kaydedilir', async () => {
    const { store, user } = await tablet();
    const dialog = await openCheck(user);
    const done = within(dialog).getByRole('button', { name: 'Yıkamayı tamamla' });
    expect(done).toBeDisabled();
    for (const c of CHECKS.slice(0, 3)) await user.click(within(dialog).getByRole('checkbox', { name: c }));
    await user.type(within(dialog).getByLabelText('Kilometre'), '86100');
    expect(done).toBeDisabled(); // bir madde eksik
    await user.click(within(dialog).getByRole('checkbox', { name: 'Dış yıkama' }));
    expect(done).toBeEnabled();
    expect(visits(store)).toEqual([]);
    await user.click(done);
    expect(await screen.findByText('34 ABC 123 yıkandı olarak işaretlendi.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Yıkama kontrolü' })).toBeNull();
    expect(visits(store)[0]).toMatchObject({ km: 86100, checks: CHECKS, washedByName: 'Ali' });
  });

  it('km önceki kayıttan düşükse onay sorulur; vazgeçilirse kaydedilmez', async () => {
    const { store, user } = await tablet(async (s) => {
      await s.markArrived('2026-12-15', car.plateNorm, 'tablet', undefined, { km: 90000, checks: [] });
    });
    const dialog = await openCheck(user);
    expect(within(dialog).getByText(/Önceki kayıt: 90\.000 km/)).toBeInTheDocument();
    for (const c of CHECKS) await user.click(within(dialog).getByRole('checkbox', { name: c }));
    await user.type(within(dialog).getByLabelText('Kilometre'), '85000');
    await user.click(within(dialog).getByRole('button', { name: 'Yıkamayı tamamla' }));
    expect(await screen.findByText(/90\.000 km.*85\.000 km/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(visits(store)).toEqual([]);
    expect(screen.getByRole('dialog', { name: 'Yıkama kontrolü' })).toBeInTheDocument();
  });

  it('zaten işaretli araçta kontrol ekranı açılmaz', async () => {
    const { user } = await tablet(async (s) => {
      await s.markArrived(TODAY, car.plateNorm, 'tablet', undefined, { km: 1, checks: [] });
    });
    await user.type(screen.getByLabelText('Plaka yazın'), '34ABC123{Enter}');
    expect(await screen.findByText('34 ABC 123 zaten işaretli.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Yıkama kontrolü' })).toBeNull();
  });

  it('km fotoğrafı okunur ve kutuya yazılır (düzeltilebilir)', async () => {
    const { user } = await tablet(undefined, async () => 'ODO 86.100 km');
    const dialog = await openCheck(user);
    await user.upload(within(dialog).getByLabelText('Km fotoğrafı çek'), new File(['x'], 'km.jpg', { type: 'image/jpeg' }));
    expect(await within(dialog).findByDisplayValue('86100')).toBeInTheDocument();
  });

  it('kontrol listesi boşsa yalnız km istenir', async () => {
    const { store, user } = await tablet(async (s) => { await s.saveSettings({ checklist: [] }); });
    const dialog = await openCheck(user);
    expect(within(dialog).queryAllByRole('checkbox')).toHaveLength(0);
    await user.type(within(dialog).getByLabelText('Kilometre'), '1200');
    await user.click(within(dialog).getByRole('button', { name: 'Yıkamayı tamamla' }));
    await screen.findByText('34 ABC 123 yıkandı olarak işaretlendi.');
    expect(visits(store)[0]).toMatchObject({ km: 1200, checks: [] });
  });
});
