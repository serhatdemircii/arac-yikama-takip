import { expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Vehicle } from '@ayt/shared';
import { Vehicles } from './Vehicles';
import { renderWithStore } from '../test-utils';

function firstValue<T>(watch: (cb: (v: T) => void) => () => void): T {
  let got!: T; watch((v) => { got = v; })(); return got;
}

it('araç listesinde son km görünür', async () => {
  const store = await renderWithStore(<Vehicles />, 'yetkili');
  let vs: Vehicle[] = [];
  store.watchVehicles((x) => { vs = x; })();
  const car = vs.filter((v) => v.active).sort((a, b) => a.plateNorm.localeCompare(b.plateNorm))[0];
  await store.markArrived('2027-01-05', car.plateNorm, 'u', { uid: 'u', name: 'Ali' }, { km: 85400, checks: [] });
  expect(await screen.findByText(/Son km: 85\.400/)).toBeInTheDocument();
});

async function carWithService(lastServiceKm: number, km: number) {
  const store = await renderWithStore(<Vehicles />, 'yetkili');
  let vs: Vehicle[] = [];
  store.watchVehicles((x) => { vs = x; })();
  const car = vs.filter((v) => v.active).sort((a, b) => a.plateNorm.localeCompare(b.plateNorm))[0];
  await store.saveVehicle({ ...car, lastServiceKm });
  await store.markArrived('2027-01-05', car.plateNorm, 'u', { uid: 'u', name: 'Ali' }, { km, checks: [] });
  return { store, car };
}

it('bakıma az kalınca kalan km görünür', async () => {
  await carWithService(40000, 49200);
  expect(await screen.findByText(/Bakıma 800 km kaldı/)).toBeInTheDocument();
});

it('bakım km geçilince uyarı ve "Bakım yapıldı" ile sıfırlama', async () => {
  const { store, car } = await carWithService(40000, 50100);
  expect(await screen.findByText('Bakım zamanı geçti')).toBeInTheDocument();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: `${car.plate} bakım yapıldı` }));
  expect(screen.getByLabelText("Bakımın yapıldığı km")).toHaveValue('50100');
  await user.click(screen.getByRole('button', { name: 'Kaydet' }));
  let vs: Vehicle[] = [];
  store.watchVehicles((x) => { vs = x; })();
  expect(vs.find((v) => v.plateNorm === car.plateNorm)!.lastServiceKm).toBe(50100);
  expect(screen.queryByText('Bakım zamanı geçti')).not.toBeInTheDocument();
});

it('personelin eklediği araçta etiket görünür', async () => {
  const store = await renderWithStore(<Vehicles />, 'yetkili');
  await store.saveVehicle({ plateNorm: '06ZZ999', plate: '06 ZZ 999', ownerName: 'Mehmet', ownerPhone: '', note: '', washDays: [1],
    active: true, createdDate: '2026-12-01', deactivatedDate: null, addedBy: 'st-ali', addedByName: 'Ali Kaya', addedNotified: false });
  expect(await screen.findByText('Personel ekledi: Ali Kaya')).toBeInTheDocument();
});

it('yıkama günü yazmaz; serviste olan araçta "Serviste" etiketi görünür', async () => {
  const store = await renderWithStore(<Vehicles />, 'yetkili');
  await store.saveVehicle({ plateNorm: '06ZZ999', plate: '06 ZZ 999', ownerName: 'Havuz', ownerPhone: '', note: '', washDays: [],
    active: true, createdDate: '2026-12-01', deactivatedDate: null, atServiceSince: '2026-12-20' });
  expect(await screen.findByText('Serviste')).toBeInTheDocument();
  expect(screen.queryByText(/Günü belirsiz/)).toBeNull();
});

it('düzenleme ekranından servise gönderilir ve servisten döndürülür', async () => {
  const store = await renderWithStore(<Vehicles />, 'yetkili');
  await store.saveVehicle({ plateNorm: '06ZZ999', plate: '06 ZZ 999', ownerName: 'Havuz', ownerPhone: '', note: '', washDays: [],
    active: true, createdDate: '2026-12-01', deactivatedDate: null });
  const user = userEvent.setup();
  await user.type(screen.getByPlaceholderText('Plaka veya sahip ara'), '06ZZ999');
  await user.click(await screen.findByRole('button', { name: 'Düzenle' }));
  await user.click(await screen.findByRole('button', { name: 'Servise gönder' }));
  const get = () => firstValue<Vehicle[]>((cb) => store.watchVehicles(cb)).find((v) => v.plateNorm === '06ZZ999')!;
  expect(get().atServiceSince).toBe('2026-12-22');
  expect(await screen.findByText('Serviste')).toBeInTheDocument();
  await user.click(await screen.findByRole('button', { name: 'Düzenle' }));
  await user.click(await screen.findByRole('button', { name: 'Servisten döndü' }));
  expect(screen.queryByText('Serviste')).toBeNull();
  expect(get().atServiceSince).toBeUndefined();
});

it('araçlar toplu seçilip silinir', async () => {
  const store = await renderWithStore(<Vehicles />, 'yetkili');
  let vs: Vehicle[] = [];
  store.watchVehicles((x) => { vs = x; })();
  const [a, b] = vs.filter((v) => v.active).sort((x, y) => x.plateNorm.localeCompare(y.plateNorm));
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Seç' }));
  await user.click(screen.getByRole('checkbox', { name: `${a.plate} seç` }));
  await user.click(screen.getByRole('checkbox', { name: `${b.plate} seç` }));
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  await user.click(screen.getByRole('button', { name: 'Seçilenleri sil (2)' }));
  expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/^2 araç silinsin mi\?/));
  confirm.mockRestore();
  store.watchVehicles((x) => { vs = x; })();
  expect(vs.some((v) => v.plateNorm === a.plateNorm || v.plateNorm === b.plateNorm)).toBe(false);
});

it('tümünü seç, düzenleme ekranından tek araç sil', async () => {
  const store = await renderWithStore(<Vehicles />, 'yetkili');
  let vs: Vehicle[] = [];
  store.watchVehicles((x) => { vs = x; })();
  const a = vs.filter((v) => v.active).sort((x, y) => x.plateNorm.localeCompare(y.plateNorm))[0];
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Seç' }));
  await user.click(screen.getByRole('button', { name: 'Tümünü seç' }));
  expect(screen.getByRole('button', { name: /^Seçilenleri sil \(\d+\)$/ })).toBeEnabled();
  await user.click(screen.getByRole('button', { name: 'Vazgeç' }));
  await user.click(screen.getAllByRole('button', { name: 'Düzenle' })[0]);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  await user.click(await screen.findByRole('button', { name: 'Aracı sil' }));
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining(`${a.plate} silinsin mi?`));
  confirm.mockRestore();
  store.watchVehicles((x) => { vs = x; })();
  expect(vs.some((v) => v.plateNorm === a.plateNorm)).toBe(false);
});

it('plaka düzeltilince bugünkü yıkama kaydı yeni plakaya taşınır', async () => {
  const store = await renderWithStore(<Vehicles />, 'yetkili');
  await store.saveVehicle({ plateNorm: '06ZZ998', plate: '06 ZZ 998', ownerName: 'Havuz', ownerPhone: '', note: '', washDays: [],
    active: true, createdDate: '2026-12-01', deactivatedDate: null });
  await store.markArrived('2026-12-22', '06ZZ998', 'demo-admin', { uid: 'st-ali', name: 'Ali Kaya' }, { km: 5, checks: [] });
  const user = userEvent.setup();
  await user.type(screen.getByPlaceholderText('Plaka veya sahip ara'), '06ZZ998');
  await user.click(await screen.findByRole('button', { name: 'Düzenle' }));
  const plate = screen.getByLabelText('Plaka');
  await user.clear(plate); await user.type(plate, '06ZZ999');
  await user.click(screen.getByRole('button', { name: 'Kaydet' }));
  const vs = firstValue<Vehicle[]>((cb) => store.watchVehicles(cb));
  expect(vs.some((v) => v.plateNorm === '06ZZ998')).toBe(false);
  expect(vs.find((v) => v.plateNorm === '06ZZ999')?.ownerName).toBe('Havuz');
  const visits = firstValue<{ plateNorm: string; washedBy?: string }[]>((cb) => store.watchVisits('2026-12-22', cb as never));
  expect(visits.some((v) => v.plateNorm === '06ZZ998')).toBe(false);
  expect(visits.find((v) => v.plateNorm === '06ZZ999')?.washedBy).toBe('st-ali');
});
