import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expectedVehicles } from '@ayt/shared';
import type { Vehicle, Visit } from '@ayt/shared';
import type { DataStore, WasherRef } from '../data/store';
import { Today } from './Today';
import { renderWithStore } from '../test-utils';

const DATE = '2026-12-22';
function first<T>(w: (cb: (v: T) => void) => () => void): T { let g!: T; w((v) => { g = v; })(); return g; }
/** bugün yıkanmamış araçlar, plaka sırasıyla */
function missing(store: DataStore): Vehicle[] {
  const vs = first<Vehicle[]>((cb) => store.watchVehicles(cb));
  const done = new Set(first<Visit[]>((cb) => store.watchVisits(DATE, cb)).map((v) => v.plateNorm));
  return expectedVehicles(vs, { date: DATE, holiday: false }).filter((v) => !done.has(v.plateNorm))
    .sort((a, b) => a.plateNorm.localeCompare(b.plateNorm));
}
const me: WasherRef = { uid: 'demo-staff', name: 'Demo Personel' };
const ali: WasherRef = { uid: 'st-ali', name: 'Ali Kaya' };

describe('Günlük araç atama', () => {
  it('yönetici personel seçip araç atar; listede kime atandığı ve kalan sayılar görünür', async () => {
    const store = await renderWithStore(<Today />, 'yetkili');
    const [a, b] = missing(store);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Araç ata' }));
    const dialog = await screen.findByRole('dialog', { name: 'Araç ata' });
    await user.selectOptions(within(dialog).getByLabelText('Personel'), 'st-ali');
    await user.click(within(dialog).getByRole('checkbox', { name: new RegExp(a.plate) }));
    await user.click(within(dialog).getByRole('checkbox', { name: new RegExp(b.plate) }));
    await user.click(within(dialog).getByRole('button', { name: 'Ata (2)' }));
    const m = first<Map<string, WasherRef>>((cb) => store.watchAssignments!(DATE, cb));
    expect(m.get(a.plateNorm)).toEqual(ali);
    expect(m.get(b.plateNorm)).toEqual(ali);
    expect(within(dialog).getByText('Ali Kaya: 2 araç')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('checkbox', { name: new RegExp(a.plate) }));
    await user.click(within(dialog).getByRole('button', { name: 'Atamayı kaldır (1)' }));
    expect(first<Map<string, WasherRef>>((cb) => store.watchAssignments!(DATE, cb)).has(a.plateNorm)).toBe(false);
  });

  it('personel yalnız kendine atananları ve atanmamışları görür; yıkadıkça düşer', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    const [a, b, c] = missing(store);
    await store.assign!(DATE, [a.plateNorm, b.plateNorm], me);
    await store.assign!(DATE, [c.plateNorm], ali);
    expect(await screen.findByRole('heading', { name: 'Bana atanan araçlar (2 kaldı)' })).toBeInTheDocument();
    expect(screen.getByText(a.plate)).toBeInTheDocument();
    expect(screen.queryByText(c.plate)).toBeNull();
    expect(screen.getByRole('heading', { name: /^Atanmamış \(/ })).toBeInTheDocument();
    await store.markArrived(DATE, a.plateNorm, me.uid, me, { km: 1, checks: [] });
    expect(await screen.findByRole('heading', { name: 'Bana atanan araçlar (1 kaldı)' })).toBeInTheDocument();
  });

  it('yıkama günü girilmemiş araç da atanabilir; personel listesinde görünür', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    await store.saveVehicle({ plateNorm: '06ZZ999', plate: '06 ZZ 999', ownerName: 'X', ownerPhone: '', note: '',
      washDays: [], active: true, createdDate: '2026-12-01', deactivatedDate: null });
    await store.assign!(DATE, ['06ZZ999'], me);
    expect(await screen.findByRole('heading', { name: 'Bana atanan araçlar (1 kaldı)' })).toBeInTheDocument();
    expect(screen.getByText('06 ZZ 999')).toBeInTheDocument();
  });

  it('yönetici atama ekranında yıkama günü girilmemiş araçları da görür', async () => {
    const store = await renderWithStore(<Today />, 'yetkili');
    await store.saveVehicle({ plateNorm: '06ZZ999', plate: '06 ZZ 999', ownerName: 'X', ownerPhone: '', note: '',
      washDays: [], active: true, createdDate: '2026-12-01', deactivatedDate: null });
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Araç ata' }));
    const dialog = await screen.findByRole('dialog', { name: 'Araç ata' });
    expect(within(dialog).getByRole('checkbox', { name: /06 ZZ 999/ })).toBeInTheDocument();
    expect(within(dialog).queryByText('günü belirsiz')).toBeNull();
  });

  it('hiç atama yoksa personel bütün araçları eskisi gibi görür', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    const [a] = missing(store);
    expect(await screen.findByText(a.plate)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Bana atanan/ })).toBeNull();
  });
});
