import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expectedVehicles } from '@ayt/shared';
import type { Vehicle, Visit } from '@ayt/shared';
import type { DataStore } from '../data/store';
import { Today } from './Today';
import { renderWithStore } from '../test-utils';

// Yıkamacı yanlış plakayı "yıkandı" işaretlerse kaydı (km, kontrol, fotoğraf) doğru plakaya taşır
const DATE = '2026-12-22';
const ME = { uid: 'demo-staff', name: 'Demo Personel' };
function first<T>(w: (cb: (v: T) => void) => () => void): T { let g!: T; w((v) => { g = v; })(); return g; }
function visits(store: DataStore): Visit[] { return first<Visit[]>((cb) => store.watchVisits(DATE, cb)); }
function missing(store: DataStore): Vehicle[] {
  const vs = first<Vehicle[]>((cb) => store.watchVehicles(cb));
  const done = new Set(visits(store).map((v) => v.plateNorm));
  return expectedVehicles(vs, { date: DATE, holiday: false }).filter((v) => !done.has(v.plateNorm));
}
const PHOTO = 'data:image/jpeg;base64,AAAA';

async function openFix(plate: string) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /^Yıkananlar/ }));
  await user.click(screen.getByRole('button', { name: `${plate} plakasını düzelt` }));
  const dialog = await screen.findByRole('dialog', { name: 'Plakayı düzelt' });
  return { user, dialog };
}

describe('Yanlış girilen plakayı düzeltme', () => {
  it('personel kendi kaydını doğru plakaya taşır; km, kontrol ve fotoğraf korunur', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    const [wrong, right] = missing(store);
    await store.markArrived(DATE, wrong.plateNorm, ME.uid, ME, { km: 4321, checks: ['İç temizlik'], photo: PHOTO });
    const { user, dialog } = await openFix(wrong.plate);
    await user.type(within(dialog).getByLabelText('Doğru plaka'), right.plate);
    await user.click(within(dialog).getByRole('button', { name: 'Düzelt' }));
    expect(await screen.findByText(`${wrong.plate} → ${right.plate} olarak düzeltildi.`)).toBeInTheDocument();
    const vs = visits(store);
    expect(vs.some((v) => v.plateNorm === wrong.plateNorm)).toBe(false);
    const moved = vs.find((v) => v.plateNorm === right.plateNorm)!;
    expect(moved).toMatchObject({ km: 4321, checks: ['İç temizlik'], washedBy: ME.uid, hasPhoto: true });
    expect(await store.loadPhoto!(DATE, right.plateNorm)).toBe(PHOTO);
    expect(await store.loadPhoto!(DATE, wrong.plateNorm)).toBeNull();
  });

  it('kayıtlı olmayan ya da bugün zaten yıkanmış plakaya taşımaz', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    const [wrong] = missing(store);
    const already = visits(store)[0];
    await store.markArrived(DATE, wrong.plateNorm, ME.uid, ME, { km: 1, checks: [] });
    const { user, dialog } = await openFix(wrong.plate);
    const input = within(dialog).getByLabelText('Doğru plaka');
    await user.type(input, '99ZZ999');
    await user.click(within(dialog).getByRole('button', { name: 'Düzelt' }));
    expect(within(dialog).getByText('Bu plaka kayıtlı değil.')).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, already.plateNorm);
    await user.click(within(dialog).getByRole('button', { name: 'Düzelt' }));
    expect(within(dialog).getByText('Bu araç bu hafta zaten yıkandı olarak işaretli.')).toBeInTheDocument();
    expect(visits(store).some((v) => v.plateNorm === wrong.plateNorm)).toBe(true);
  });

  it('personel başkasının kaydında düzelt düğmesini görmez', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    const other = visits(store).find((v) => v.markedBy !== ME.uid)!;
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Yıkananlar/ }));
    const plate = first<Vehicle[]>((cb) => store.watchVehicles(cb)).find((v) => v.plateNorm === other.plateNorm)!.plate;
    expect(screen.queryByRole('button', { name: `${plate} plakasını düzelt` })).toBeNull();
  });

  it('yönetici herhangi bir kaydı düzeltebilir', async () => {
    const store = await renderWithStore(<Today />, 'yetkili');
    const [right] = missing(store);
    const vs = first<Vehicle[]>((cb) => store.watchVehicles(cb));
    const wrong = vs.find((v) => v.plateNorm === visits(store)[0].plateNorm)!;
    const { user, dialog } = await openFix(wrong.plate);
    await user.type(within(dialog).getByLabelText('Doğru plaka'), right.plate);
    await user.click(within(dialog).getByRole('button', { name: 'Düzelt' }));
    expect(await screen.findByText(`${wrong.plate} → ${right.plate} olarak düzeltildi.`)).toBeInTheDocument();
    expect(visits(store).some((v) => v.plateNorm === right.plateNorm)).toBe(true);
  });

  it('aynı plaka yazılınca ne yapılacağı açıklanır', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    const [wrong] = missing(store);
    await store.markArrived(DATE, wrong.plateNorm, ME.uid, ME, { km: 1, checks: [] });
    const { user, dialog } = await openFix(wrong.plate);
    await user.type(within(dialog).getByLabelText('Doğru plaka'), wrong.plate);
    await user.click(within(dialog).getByRole('button', { name: 'Düzelt' }));
    expect(within(dialog).getByText(`Kutuya ${wrong.plate} yerine aracın doğru plakasını yazın.`)).toBeInTheDocument();
  });

  it('yönetici: doğru plaka kayıtlı değilse aracın plakası değiştirilir, yıkamalar taşınır', async () => {
    const store = await renderWithStore(<Today />, 'yetkili');
    const vs = first<Vehicle[]>((cb) => store.watchVehicles(cb));
    const wrong = vs.find((v) => v.plateNorm === visits(store)[0].plateNorm)!;
    const { user, dialog } = await openFix(wrong.plate);
    await user.type(within(dialog).getByLabelText('Doğru plaka'), '34 ZZ 9876');
    await user.click(within(dialog).getByRole('button', { name: 'Düzelt' }));
    expect(within(dialog).getByText(/34 ZZ 9876 kayıtlı değil/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Aracın plakasını 34 ZZ 9876 yap' }));
    expect(await screen.findByText(`${wrong.plate} → 34 ZZ 9876 olarak düzeltildi.`)).toBeInTheDocument();
    const after = first<Vehicle[]>((cb) => store.watchVehicles(cb));
    expect(after.some((v) => v.plateNorm === wrong.plateNorm)).toBe(false);
    expect(after.find((v) => v.plateNorm === '34ZZ9876')).toMatchObject({ ownerName: wrong.ownerName });
    expect(visits(store).some((v) => v.plateNorm === '34ZZ9876')).toBe(true);
  });

  it('personele araç plakasını değiştirme önerilmez', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    const [wrong] = missing(store);
    await store.markArrived(DATE, wrong.plateNorm, ME.uid, ME, { km: 1, checks: [] });
    const { user, dialog } = await openFix(wrong.plate);
    await user.type(within(dialog).getByLabelText('Doğru plaka'), '34 ZZ 9876');
    await user.click(within(dialog).getByRole('button', { name: 'Düzelt' }));
    expect(within(dialog).getByText('Bu plaka kayıtlı değil.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Aracın plakasını/ })).toBeNull();
  });
});
