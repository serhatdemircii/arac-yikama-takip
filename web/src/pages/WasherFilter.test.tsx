import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expectedVehicles, washerOf } from '@ayt/shared';
import type { Vehicle, Visit } from '@ayt/shared';
import type { DataStore } from '../data/store';
import { Today } from './Today';
import { renderWithStore } from '../test-utils';

// Demo: bugün ilk 70 araç sırayla 6 personele yıkatılmış → Demo Personel ve Ali Kaya 12'şer araç
const DATE = '2026-12-22';
function first<T>(w: (cb: (v: T) => void) => () => void): T { let g!: T; w((v) => { g = v; })(); return g; }
function missing(store: DataStore): Vehicle[] {
  const vs = first<Vehicle[]>((cb) => store.watchVehicles(cb));
  const done = new Set(first<Visit[]>((cb) => store.watchVisits(DATE, cb)).map((v) => v.plateNorm));
  return expectedVehicles(vs, { date: DATE, holiday: false }).filter((v) => !done.has(v.plateNorm));
}

describe('Kişiye göre süzme', () => {
  it('silinmiş araca ait yıkama da Yıkananlar listesinde görünür; sayılar tutarlı', async () => {
    const store = await renderWithStore(<Today />, 'yetkili');
    const [a] = missing(store);
    const ali = { uid: 'st-ali', name: 'Ali Kaya' };
    await store.markArrived(DATE, a.plateNorm, 'demo-admin', ali, { km: 1, checks: [] });
    await store.deleteVehicles([a.plateNorm]);
    const user = userEvent.setup();
    expect(await screen.findByText('Ayrıca liste dışı 1 araç yıkandı · toplam 71')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Ali Kaya (13)' }));
    expect(screen.getByRole('button', { name: 'Yıkananlar (13)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Yıkananlar (13)' }));
    expect(screen.getByText(a.plate)).toBeInTheDocument();
    expect(screen.getByText('Kayıtlı değil (silinmiş ya da plakası değişmiş)')).toBeInTheDocument();
  });

  it('yetkilinin ya da listede olmayan birinin yıkadıkları ayrı düğmede sayılır; toplam tutar', async () => {
    const store = await renderWithStore(<Today />, 'yetkili');
    const [a, b] = missing(store);
    await store.markArrived(DATE, a.plateNorm, 'demo-admin', { uid: 'demo-admin', name: 'Demo Yetkili' }, { km: 1, checks: [] });
    await store.markArrived(DATE, b.plateNorm, 'demo-admin', { uid: 'eski-personel', name: 'Eski Personel' }, { km: 1, checks: [] });
    const user = userEvent.setup();
    expect(await screen.findByRole('button', { name: 'Herkes (72)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Yetkili / diğer (2)' }));
    expect(screen.getByText('Yetkililer ve listede olmayan kişiler: bugün toplam 2 araç yıkandı')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yıkananlar (2)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yıkanmayanlar (0)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Yıkananlar (2)' }));
    expect(screen.getByText(a.plate)).toBeInTheDocument();
    expect(screen.getByText(b.plate)).toBeInTheDocument();
  });

  it('yönetici kişi seçince o kişinin yıkadıklarını ve kalan atananlarını görür', async () => {
    const store = await renderWithStore(<Today />, 'yetkili');
    const [a, b, c] = missing(store);
    await store.assign!(DATE, [a.plateNorm, b.plateNorm, c.plateNorm], { uid: 'st-ali', name: 'Ali Kaya' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ali Kaya (12)' }));
    expect(screen.getByText('Ali Kaya: atanan 3 araçtan 0 yıkandı · 3 kaldı')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yıkanmayanlar (3)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yıkananlar (12)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Herkes (70)' }));
    expect(screen.getByRole('button', { name: 'Yıkananlar (70)' })).toBeInTheDocument();
    expect(screen.queryByText(/Ali Kaya:/)).toBeNull();
  });

  it('yetkililer yıkamacı listesinde görünmez (süzgeç ve atama)', async () => {
    await renderWithStore(<Today />, 'yetkili');
    const user = userEvent.setup();
    await screen.findByRole('button', { name: 'Ali Kaya (12)' });
    expect(screen.queryByRole('button', { name: /^Demo Yetkili/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Araç ata' }));
    const dialog = await screen.findByRole('dialog', { name: 'Araç ata' });
    expect(within(dialog).queryByRole('option', { name: 'Demo Yetkili' })).toBeNull();
    expect(within(dialog).getByRole('option', { name: 'Ali Kaya' })).toBeInTheDocument();
  });

  it('personel kendi sayısını görür: kaç yıkadı, kaç kaldı', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    expect(await screen.findByText('Bugün toplam 12 araç yıkadınız')).toBeInTheDocument();
    const [a, b] = missing(store);
    await store.assign!(DATE, [a.plateNorm, b.plateNorm], { uid: 'demo-staff', name: 'Demo Personel' });
    expect(await screen.findByText('Size atanan 2 araç: 0 yıkandı · 2 kaldı')).toBeInTheDocument();
  });

  it('personel atananı yıkadıkça kalan düşer (7 atanan, 5 yıkandı → 2 kaldı)', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    const seven = missing(store).slice(0, 7);
    const me = { uid: 'demo-staff', name: 'Demo Personel' };
    await store.assign!(DATE, seven.map((v) => v.plateNorm), me);
    for (const v of seven.slice(0, 5)) await store.markArrived(DATE, v.plateNorm, me.uid, me, { km: 1, checks: [] });
    expect(await screen.findByText('Size atanan 7 araç: 5 yıkandı · 2 kaldı')).toBeInTheDocument();
    expect(screen.getByText('Bugün toplam 17 araç yıkadınız')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bana atanan araçlar (2 kaldı)' })).toBeInTheDocument();
  });

  it('atanan araç yıkanınca: 1 yıkandı · 0 kaldı ve kutlama mesajı', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    const [a] = missing(store);
    const me = { uid: 'demo-staff', name: 'Demo Personel' };
    await store.assign!(DATE, [a.plateNorm], me);
    await store.markArrived(DATE, a.plateNorm, me.uid, me, { km: 1, checks: [] });
    expect(await screen.findByText('Size atanan 1 araç: 1 yıkandı · 0 kaldı')).toBeInTheDocument();
    expect(screen.getByText('Bugün toplam 13 araç yıkadınız')).toBeInTheDocument();
    expect(screen.getByText('Size atanan 1 aracın hepsi yıkandı 🎉')).toBeInTheDocument();
  });

  it('personel "Ben" seçince yalnız kendi yıkadıklarını görür', async () => {
    await renderWithStore(<Today />, 'personel');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ben (12)' }));
    expect(screen.getByRole('button', { name: 'Yıkananlar (12)' })).toBeInTheDocument();
  });

  it('haftalık sayaç: pazartesiden bugüne günlük ve toplam; yeni yıkama eklenince artar', async () => {
    const store = await renderWithStore(<Today />, 'personel');
    const mon = (await store.loadRange('2026-12-21', '2026-12-21')).visits.filter((v) => washerOf(v) === 'demo-staff').length;
    expect(await screen.findByText(`Bu hafta toplam ${mon + 12} araç yıkadınız`)).toBeInTheDocument();
    expect(screen.getByText(`Pzt ${mon} · Sal 12`)).toBeInTheDocument();
    const [a] = missing(store);
    await store.markArrived(DATE, a.plateNorm, 'demo-staff', { uid: 'demo-staff', name: 'Demo Personel' }, { km: 1, checks: [] });
    expect(await screen.findByText(`Bu hafta toplam ${mon + 13} araç yıkadınız`)).toBeInTheDocument();
    expect(screen.getByText(`Pzt ${mon} · Sal 13`)).toBeInTheDocument();
  });

  it('yönetici kişi seçince o kişinin haftalık toplamını görür', async () => {
    const store = await renderWithStore(<Today />, 'yetkili');
    const mon = (await store.loadRange('2026-12-21', '2026-12-21')).visits.filter((v) => washerOf(v) === 'st-ali').length;
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ali Kaya (12)' }));
    expect(await screen.findByText(`Bu hafta toplam ${mon + 12} araç yıkadı`)).toBeInTheDocument();
    expect(screen.getByText(`Pzt ${mon} · Sal 12`)).toBeInTheDocument();
  });
});
