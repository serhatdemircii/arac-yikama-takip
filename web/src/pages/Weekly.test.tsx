import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expectedVehicles } from '@ayt/shared';
import type { Vehicle, Visit } from '@ayt/shared';
import { AuthProvider } from '../auth/AuthProvider';
import { createDemoStore } from '../data/demoStore';
import { StoreProvider } from '../data/StoreContext';
import { TEST_NOW } from '../test-utils';
import { Today } from './Today';
import { Reports } from './Reports';

// Haftalık düzen: her araç haftada bir kez yıkanır, sayaç pazartesi sıfırlanır. TEST_NOW salı 22 Aralık.
const MON = '2026-12-21';
const TUE = '2026-12-22';
const ALI = { uid: 'st-ali', name: 'Ali Kaya' };
function first<T>(w: (cb: (v: T) => void) => () => void): T { let g!: T; w((v) => { g = v; })(); return g; }

async function setup(as: 'yetkili' | 'personel', ui = <Today />) {
  const store = createDemoStore(() => TEST_NOW);
  const vs = first<Vehicle[]>((cb) => store.watchVehicles(cb));
  const done = new Set(first<Visit[]>((cb) => store.watchVisits(TUE, cb)).map((v) => v.plateNorm));
  const [mon] = expectedVehicles(vs, { date: TUE, holiday: false }).filter((v) => !done.has(v.plateNorm));
  await store.markArrived(MON, mon.plateNorm, ALI.uid, ALI, { km: 1, checks: [] });
  await store.signIn(as, '');
  render(<StoreProvider store={store}><AuthProvider><MemoryRouter>{ui}</MemoryRouter></AuthProvider></StoreProvider>);
  return { store, mon };
}

describe('Haftalık yıkama düzeni', () => {
  it('pazartesi yıkanan araç salı yıkanmayanlarda çıkmaz, yıkananlarda gün adıyla görünür', async () => {
    const { mon } = await setup('yetkili');
    expect(await screen.findByText('Bu hafta 71 / 100 yıkandı')).toBeInTheDocument();
    expect(screen.getByText('Bugün 70 araç yıkandı')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yıkanmayanlar (29)' })).toBeInTheDocument();
    expect(screen.queryByText(mon.plate)).toBeNull();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Yıkananlar (71)' }));
    const row = screen.getByText(mon.plate).closest('.item') as HTMLElement;
    expect(within(row).getByText(/^Pzt · Ali Kaya · /)).toBeInTheDocument();
    // önceki günün kaydı bugünün ekranından geri alınmaz / düzeltilmez
    expect(within(row).queryByRole('button', { name: 'Geri al' })).toBeNull();
    expect(within(row).queryByRole('button', { name: `${mon.plate} plakasını düzelt` })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ali Kaya (13)' })).toBeInTheDocument();
  });

  it('raporlar: haftalık sekmede bu haftanın kaç aracı yıkandığı ve yıkama sayısı görünür', async () => {
    await setup('yetkili', <Reports />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Bu hafta' }));
    expect(await screen.findByText('71 yıkama')).toBeInTheDocument();
    const row = screen.getByText('71 yıkama').closest('tr') as HTMLElement;
    expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual([expect.stringContaining('21 Ara'), '100', '71', '29', '%71']);
    await user.click(screen.getByRole('button', { name: 'Günlük' }));
    const today = screen.getByRole('link', { name: /22 Ara/ }).closest('tr') as HTMLElement;
    expect(within(today).getAllByRole('cell').map((c) => c.textContent).slice(1, 4)).toEqual(['70', '71/100', '29']);
  });
});
