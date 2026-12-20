import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Vehicle, Visit, Washer } from '@ayt/shared';
import { App } from '../App';
import { createLocalStore, memoryPersist } from '../data/localStore';
import type { DataStore } from '../data/store';
import { TEST_NOW, completeWashCheck } from '../test-utils';
import { holdLock } from '../lib/lockHold';

const car: Vehicle = {
  plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'Ayşe', ownerPhone: '', note: '',
  washDays: [2], active: true, createdDate: '2026-12-01', deactivatedDate: null, // 22.12.2026 Salı
};

function last<T>(watch: (cb: (v: T) => void) => () => void): T {
  let got!: T; watch((v) => { got = v; })(); return got;
}

async function tablet(prepare?: (s: DataStore) => Promise<void>, persist = memoryPersist()) {
  const store = await createLocalStore({ persist, clock: () => TEST_NOW, ocr: async () => '' });
  if (prepare) await prepare(store);
  render(<App store={store} />);
  return { store, user: userEvent.setup() };
}

beforeEach(() => { window.history.pushState({}, '', '/'); });

describe('Tablet sürümü', () => {
  it('ilk açılışta kurulum: PIN ve personel adları girilir, sonra Bugün açılır', async () => {
    const { store, user } = await tablet();
    expect(await screen.findByRole('heading', { name: 'Kurulum' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Yönetici PIN (4 rakam)'), '2468');
    await user.type(screen.getByLabelText('PIN tekrar'), '2469');
    await user.type(screen.getByLabelText('Personel adları (her satıra bir ad)'), 'Mehmet{Enter}Ali');
    await user.click(screen.getByRole('button', { name: 'Kurulumu bitir' }));
    expect(await screen.findByText("PIN'ler aynı değil.")).toBeInTheDocument();
    await user.clear(screen.getByLabelText('PIN tekrar'));
    await user.type(screen.getByLabelText('PIN tekrar'), '2468');
    await user.click(screen.getByRole('button', { name: 'Kurulumu bitir' }));
    expect(await screen.findByRole('heading', { name: 'Bugün' })).toBeInTheDocument();
    expect(store.hasPin!()).toBe(true);
    expect(last<Washer[]>((cb) => store.watchWashers(cb)).map((w) => w.name)).toEqual(['Mehmet', 'Ali']);
  });

  it('yönetici bölümleri PIN ile açılır ve kilitlenir', async () => {
    const { user } = await tablet(async (s) => { await s.setPin!('2468'); s.lock!(); });
    await screen.findByRole('heading', { name: 'Bugün' });
    expect(screen.queryByRole('link', { name: /Raporlar/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Yönetici girişi' }));
    const dialog = await screen.findByRole('dialog', { name: 'Yönetici PIN' });
    await user.type(within(dialog).getByLabelText('PIN'), '1111');
    await user.click(within(dialog).getByRole('button', { name: 'Aç' }));
    expect(await within(dialog).findByText('PIN yanlış.')).toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText('PIN'));
    await user.type(within(dialog).getByLabelText('PIN'), '2468');
    await user.click(within(dialog).getByRole('button', { name: 'Aç' }));
    expect(await screen.findByRole('link', { name: /Raporlar/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Kilitle' }));
    expect(screen.queryByRole('link', { name: /Raporlar/ })).toBeNull();
  });

  it('yıkayan seçilmeden işaretlenmez; seçince kayıt o kişiye yazılır ve seçim hatırlanır', async () => {
    const { store, user } = await tablet(async (s) => {
      await s.setPin!('2468'); await s.saveVehicle(car); await s.saveWasher!({ name: 'Ali', active: true }); s.lock!();
    });
    await screen.findByRole('heading', { name: 'Bugün' });
    const input = screen.getByPlaceholderText('ya da plakayı yazın');
    await user.type(input, '34ABC123{Enter}');
    expect(await screen.findByText('Önce yıkayanı seçin.')).toBeInTheDocument();
    expect(last<Visit[]>((cb) => store.watchVisits('2026-12-22', cb))).toEqual([]);
    await user.selectOptions(screen.getByLabelText('Yıkayan'), 'Ali');
    await user.type(input, '34ABC123{Enter}');
    await completeWashCheck(user);
    expect(await screen.findByText('34 ABC 123 yıkandı olarak işaretlendi.')).toBeInTheDocument();
    expect(last<Visit[]>((cb) => store.watchVisits('2026-12-22', cb))[0]).toMatchObject({ washedByName: 'Ali' });
    expect(last<{ currentWasher: string | null }>((cb) => store.watchLocal!(cb)).currentWasher).not.toBeNull();
  });

  it('yönetici Ayarlar\'dan personel ekler', async () => {
    const { store, user } = await tablet(async (s) => { await s.setPin!('2468'); });
    await user.click(await screen.findByRole('link', { name: /Ayarlar/ }));
    await user.type(await screen.findByLabelText('Yeni personel adı'), 'Hasan Demir');
    await user.click(screen.getByRole('button', { name: 'Personel ekle' }));
    expect(await screen.findByText('Hasan Demir')).toBeInTheDocument();
    expect(last<Washer[]>((cb) => store.watchWashers(cb)).map((w) => w.name)).toEqual(['Hasan Demir']);
    expect(screen.queryByRole('button', { name: 'Kullanıcı ekle' })).toBeNull();
  });

  it('hiç yedek alınmadıysa Bugün ekranında hatırlatır', async () => {
    await tablet(async (s) => { await s.setPin!('2468'); await s.saveVehicle(car); s.lock!(); });
    expect(await screen.findByText(/Henüz yedek alınmadı/)).toBeInTheDocument();
  });

  it('veri dosyası okunamadıysa kurulum ekranında açık bir uyarı görünür', async () => {
    await tablet(undefined, memoryPersist('{"vehicles": [ yarım'));
    expect(await screen.findByRole('heading', { name: 'Kurulum' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/okunamadı/);
  });

  it('dosya seçici / paylaş menüsü açılırken yönetici kilitlenmez; normal arka plana geçişte kilitlenir', async () => {
    await tablet(async (s) => { await s.setPin!('2468'); });
    expect(await screen.findByRole('link', { name: /Raporlar/ })).toBeInTheDocument();
    const setVis = (v: 'hidden' | 'visible') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
      act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    };
    holdLock();
    setVis('hidden');
    setVis('visible');
    expect(screen.getByRole('link', { name: /Raporlar/ })).toBeInTheDocument();
    setVis('hidden');
    expect(screen.queryByRole('link', { name: /Raporlar/ })).toBeNull();
    setVis('visible');
  });

  it('PIN değiştirirken yeni PIN iki kez yazılır; uyuşmazsa PIN değişmez', async () => {
    const { store, user } = await tablet(async (s) => { await s.setPin!('2468'); });
    await user.click(await screen.findByRole('link', { name: /Ayarlar/ }));
    await user.type(await screen.findByLabelText('Yeni PIN (4 rakam)'), '1357');
    await user.type(screen.getByLabelText('Yeni PIN tekrar'), '1358');
    await user.click(screen.getByRole('button', { name: "PIN'i değiştir" }));
    expect(await screen.findByText("PIN'ler aynı değil.")).toBeInTheDocument();
    expect(await store.unlock!('2468')).toBe(true);
    await user.clear(screen.getByLabelText('Yeni PIN tekrar'));
    await user.type(screen.getByLabelText('Yeni PIN tekrar'), '1357');
    await user.click(screen.getByRole('button', { name: "PIN'i değiştir" }));
    expect(await screen.findByText('PIN değiştirildi.')).toBeInTheDocument();
    expect(await store.unlock!('1357')).toBe(true);
  });
});
