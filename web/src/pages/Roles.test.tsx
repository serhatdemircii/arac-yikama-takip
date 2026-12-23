import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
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
    await screen.findByText('Bu hafta 71 / 100 yıkandı');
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

describe('Kullanıcı düzenleme', () => {
  it('yönetici bir kişinin adını düzeltir; yıkamacı listesinde de yeni ad görünür', async () => {
    const { store, user } = await open('yetkili', '/ayarlar');
    const row = (await screen.findByText('Demo Personel')).closest('.item') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'Demo Personel düzenle' }));
    const dialog = await screen.findByRole('dialog', { name: 'Kullanıcıyı düzenle' });
    const input = within(dialog).getByLabelText('Ad soyad');
    await user.clear(input);
    await user.type(input, 'Ayşe Demir');
    await user.click(within(dialog).getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText('Ayşe Demir')).toBeInTheDocument();
    expect(screen.queryByText('Demo Personel')).toBeNull();
    const washers = await new Promise<{ uid: string; name: string }[]>((r) => { const off = store.watchWashers((w) => { r(w); queueMicrotask(() => off()); }); });
    expect(washers.find((w) => w.uid === 'demo-staff')?.name).toBe('Ayşe Demir');
  });

  it('boş ad kaydedilmez', async () => {
    const { user } = await open('yetkili', '/ayarlar');
    const row = (await screen.findByText('Demo Personel')).closest('.item') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'Demo Personel düzenle' }));
    const dialog = await screen.findByRole('dialog', { name: 'Kullanıcıyı düzenle' });
    await user.clear(within(dialog).getByLabelText('Ad soyad'));
    await user.click(within(dialog).getByRole('button', { name: 'Kaydet' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Ad boş olamaz');
  });

  it('geçersiz ya da başkasına ait numara kaydedilmez; geçerli numara kaydedilir', async () => {
    const { store, user } = await open('yetkili', '/ayarlar');
    const row = (await screen.findByText('Demo Personel')).closest('.item') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'Demo Personel düzenle' }));
    const dialog = await screen.findByRole('dialog', { name: 'Kullanıcıyı düzenle' });
    const phone = within(dialog).getByLabelText('Telefon');
    await user.clear(phone); await user.type(phone, '0212 111');
    await user.click(within(dialog).getByRole('button', { name: 'Kaydet' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Telefon numarası geçersiz');
    await store.createUser({ name: 'Veli', login: '0533 111 22 33', password: 'gizli123', role: 'staff' });
    await user.clear(phone); await user.type(phone, '05331112233');
    await user.click(within(dialog).getByRole('button', { name: 'Kaydet' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Bu numara başka bir kullanıcıda kayıtlı');
    await user.clear(phone); await user.type(phone, '0544 777 88 99');
    await user.click(within(dialog).getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await store.listUsers()).find((u) => u.uid === 'demo-staff')?.phone).toBe('05447778899');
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
    await user.type(screen.getByLabelText('Telefon numarası'), '0532 000 00 01');
    await user.type(screen.getByLabelText('Şifre'), 'gizli123');
    await user.type(screen.getByLabelText('Şifre tekrar'), 'gizli124');
    await user.click(screen.getByRole('button', { name: 'Kurulumu tamamla' }));
    expect(await screen.findByText('Şifreler aynı değil.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Şifre tekrar'));
    await user.type(screen.getByLabelText('Şifre tekrar'), 'gizli123');
    await user.click(screen.getByRole('button', { name: 'Kurulumu tamamla' }));
    expect(createFirstAdmin).toHaveBeenCalledWith({ name: 'Serhat', login: '0532 000 00 01', password: 'gizli123' });
    expect(await screen.findByRole('heading', { name: 'Bugün' })).toBeInTheDocument();
  });

  it('giriş telefon numarası ve şifreyle yapılır; hata iletisi gösterilir', async () => {
    localStorage.clear();
    const store = createDemoStore(() => TEST_NOW);
    (store as { kind: string }).kind = 'firebase';
    store.hasAdmin = async () => true;
    const signIn = vi.fn(async () => { throw new Error('Telefon numarası veya şifre hatalı.'); });
    store.signIn = signIn;
    window.history.pushState({}, '', '/giris');
    render(<App store={store} />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Telefon numarası'), '0533 111 22 33');
    await user.type(screen.getByLabelText('Şifre'), 'ali1234');
    await user.click(screen.getByRole('button', { name: 'Giriş yap' }));
    expect(signIn).toHaveBeenCalledWith('0533 111 22 33', 'ali1234');
    expect(await screen.findByText('Telefon numarası veya şifre hatalı.')).toBeInTheDocument();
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
