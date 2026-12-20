import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Vehicle } from '@ayt/shared';
import { App } from '../App';
import { createDemoStore } from '../data/demoStore';
import { TEST_NOW, completeWashCheck } from '../test-utils';

function first<T>(watch: (cb: (v: T) => void) => () => void): T {
  let got!: T; watch((v) => { got = v; })(); return got;
}

async function open(as: 'yetkili' | 'personel' | null, path = '/') {
  localStorage.clear();
  const store = createDemoStore(() => TEST_NOW);
  if (as) await store.signIn(as, '');
  window.history.pushState({}, '', path);
  render(<App store={store} />);
  return { store, user: userEvent.setup() };
}

beforeEach(() => { window.history.pushState({}, '', '/'); });

describe('Yıkayıcı (personel) görünümü', () => {
  it('menüde yalnız Bugün var; araç, rapor, ayar ve geçmiş gün sayfaları açılmaz', async () => {
    await open('personel');
    await screen.findByRole('heading', { name: 'Bugün' });
    expect(screen.getByRole('link', { name: /Bugün/ })).toBeInTheDocument();
    for (const n of [/Araçlar/, /Raporlar/, /Ayarlar/]) expect(screen.queryByRole('link', { name: n })).toBeNull();
  });

  it.each(['/araclar', '/raporlar', '/ayarlar', '/gun/2026-12-21'])('%s adresi Bugün\'e döner', async (path) => {
    await open('personel', path);
    expect(await screen.findByRole('heading', { name: 'Bugün' })).toBeInTheDocument();
  });

  it('araç sahiplerinin telefonları görünmez', async () => {
    await open('personel');
    await screen.findByRole('heading', { name: 'Bugün' });
    expect(screen.queryAllByRole('link', { name: / ara$/ })).toHaveLength(0);
  });

  it('yalnız kendi işaretlediği aracı geri alabilir', async () => {
    const { store, user } = await open('personel');
    const vs = first<Vehicle[]>((cb) => store.watchVehicles(cb));
    await user.type(await screen.findByLabelText('Plaka yazın'), `${vs[90].plateNorm}{Enter}`);
    await completeWashCheck(user);
    await screen.findByText('71 / 100 yıkandı');
    await user.click(screen.getByRole('button', { name: /Yıkananlar/ }));
    const mine = first<import('@ayt/shared').Visit[]>((cb) => store.watchVisits('2026-12-22', cb)).filter((v) => v.markedBy === 'demo-staff');
    const all = first<import('@ayt/shared').Visit[]>((cb) => store.watchVisits('2026-12-22', cb));
    expect(mine.length).toBeLessThan(all.length); // başkalarının işaretleri de var
    expect(screen.getAllByRole('button', { name: 'Geri al' })).toHaveLength(mine.length);
  });
});

describe('Yönetici görünümü', () => {
  it('tüm menüler ve telefon numaraları görünür', async () => {
    await open('yetkili');
    await screen.findByRole('heading', { name: 'Bugün' });
    for (const n of [/Bugün/, /Araçlar/, /Raporlar/, /Ayarlar/]) expect(screen.getByRole('link', { name: n })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: / ara$/ }).length).toBeGreaterThan(0);
  });

  it('Ayarlar\'da bir kişinin erişimini kaldırır', async () => {
    const { store, user } = await open('yetkili', '/ayarlar');
    const removeAccess = vi.fn(async () => {});
    store.removeAccess = removeAccess;
    const row = (await screen.findByText('Demo Personel')).closest('.item') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'Erişimi kaldır' }));
    await user.click(await screen.findByRole('button', { name: 'Evet' }));
    expect(removeAccess).toHaveBeenCalledWith('demo-staff');
  });
});

describe('İlk kurulum', () => {
  it('hiç yönetici yokken girişte yönetici hesabı oluşturulur', async () => {
    localStorage.clear();
    const store = createDemoStore(() => TEST_NOW);
    store.hasAdmin = async () => false;
    const createFirstAdmin = vi.fn(async () => { await store.signIn('yetkili', ''); });
    store.createFirstAdmin = createFirstAdmin;
    window.history.pushState({}, '', '/giris');
    render(<App store={store} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'İlk kurulum: yönetici hesabı oluştur' }));
    await user.type(screen.getByLabelText('Adınız'), 'Serhat');
    await user.type(screen.getByLabelText('E-posta'), 'patron@ornek.com');
    await user.type(screen.getByLabelText('Şifre'), 'gizli123');
    await user.type(screen.getByLabelText('Şifre tekrar'), 'gizli124');
    await user.click(screen.getByRole('button', { name: 'Kurulumu tamamla' }));
    expect(await screen.findByText('Şifreler aynı değil.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Şifre tekrar'));
    await user.type(screen.getByLabelText('Şifre tekrar'), 'gizli123');
    await user.click(screen.getByRole('button', { name: 'Kurulumu tamamla' }));
    expect(createFirstAdmin).toHaveBeenCalledWith({ name: 'Serhat', email: 'patron@ornek.com', password: 'gizli123' });
    expect(await screen.findByRole('heading', { name: 'Bugün' })).toBeInTheDocument();
  });

  it('kurulum yapılmışsa bu seçenek görünmez', async () => {
    localStorage.clear();
    const store = createDemoStore(() => TEST_NOW);
    store.hasAdmin = async () => true;
    store.signOut();
    window.history.pushState({}, '', '/giris');
    render(<App store={store} />);
    await screen.findByRole('button', { name: /Yetkili olarak gir/ });
    expect(screen.queryByRole('button', { name: 'İlk kurulum: yönetici hesabı oluştur' })).toBeNull();
  });
});
