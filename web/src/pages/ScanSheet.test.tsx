import { describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Vehicle } from '@ayt/shared';
import { Today } from './Today';
import { renderWithStore, completeWashCheck } from '../test-utils';

function firstValue<T>(watch: (cb: (v: T) => void) => () => void): T {
  let got!: T; watch((v) => { got = v; })(); return got;
}

async function setup(read: (vs: Vehicle[]) => string | Error, as: 'yetkili' | 'personel' = 'personel') {
  const store = await renderWithStore(<Today />, as);
  const vs = firstValue<Vehicle[]>((cb) => store.watchVehicles(cb));
  store.readPlate = async () => { const r = read(vs); if (r instanceof Error) throw r; return r; };
  const user = userEvent.setup();
  await user.upload(await screen.findByLabelText('Plakayı çek'), new File(['x'], 'foto.jpg', { type: 'image/jpeg' }));
  return { store, vs, user };
}

describe('Kamerayla plaka okuma', () => {
  it('tam eşleşmede aracı gösterir, onaylayınca işaretler', async () => {
    const { vs, user } = await setup((vs) => `TR\n${vs[90].plate}`);
    expect(await screen.findByRole('dialog', { name: 'Okunan plaka' })).toBeInTheDocument();
    expect(screen.getByText(vs[90].ownerName, { selector: '.scan-owner' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Kontrole geç' }));
    await completeWashCheck(user);
    expect(await screen.findByText('71 / 100 yıkandı')).toBeInTheDocument();
  });

  it('bir karakter farkta öneri sunar, öneriye dokununca işaretler', async () => {
    const { vs, user } = await setup((vs) => {
      const p = vs[95].plateNorm;
      const last = p.at(-1) === '9' ? '8' : '9';
      return p.slice(0, -1) + last;
    });
    expect(await screen.findByText('Bunu mu demek istediniz?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: new RegExp(vs[95].plate) }));
    await completeWashCheck(user);
    expect(await screen.findByText('71 / 100 yıkandı')).toBeInTheDocument();
  });

  it('zaten işaretli aracı söyler, düğme göstermez', async () => {
    await setup((vs) => vs[0].plate);
    expect(await screen.findByText('Bu araç zaten işaretli.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kontrole geç' })).toBeNull();
  });

  it('bugün yıkama günü olmayan aracı söyler', async () => {
    const store = await renderWithStore(<Today />);
    await store.saveVehicle({ plateNorm: '06ZZ999', plate: '06 ZZ 999', ownerName: 'X', ownerPhone: '', note: '',
      washDays: [((new Date('2026-12-22').getDay() + 2) % 7) as Vehicle['washDays'][number]], active: true, createdDate: '2026-12-01', deactivatedDate: null });
    store.readPlate = async () => '06 ZZ 999';
    await userEvent.setup().upload(await screen.findByLabelText('Plakayı çek'), new File(['x'], 'f.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText('Bu aracın bugün yıkama günü değil.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kontrole geç' })).toBeNull();
  });

  it('okunamazsa söyler; elle düzeltip işaretlenebilir', async () => {
    const { vs, user } = await setup(() => new Error('ağ'));
    expect(await screen.findByText('Plaka okunamadı. Tekrar çekin ya da plakayı yazın.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Plakayı yazın'), vs[90].plateNorm);
    await user.click(screen.getByRole('button', { name: 'Kontrole geç' }));
    await completeWashCheck(user);
    expect(await screen.findByText('71 / 100 yıkandı')).toBeInTheDocument();
  });
});

describe('Okuma takılırsa', () => {
  it('süre dolunca okunamadı der; yazarak devam edilebilir', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const store = await renderWithStore(<Today />);
      store.readPlate = () => new Promise<string>(() => {});
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).upload(await screen.findByLabelText('Plakayı çek'), new File(['x'], 'f.jpg', { type: 'image/jpeg' }));
      await act(async () => { vi.advanceTimersByTime(31_000); });
      expect(await screen.findByText('Plaka okunamadı. Tekrar çekin ya da plakayı yazın.')).toBeInTheDocument();
      expect(screen.getByLabelText('Plakayı yazın')).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });
});

describe('Yıkayan personel', () => {
  it('personel yıkayan seçmez: kayıt kendi adına yazılır', async () => {
    const { store, vs, user } = await setup((vs) => vs[90].plate);
    const go = await screen.findByRole('button', { name: 'Kontrole geç' });
    expect(screen.queryByLabelText('Yıkayan')).toBeNull();
    await user.click(go);
    await completeWashCheck(user);
    await screen.findByText('71 / 100 yıkandı');
    const visits = firstValue<import('@ayt/shared').Visit[]>((cb) => store.watchVisits('2026-12-22', cb));
    expect(visits.find((v) => v.plateNorm === vs[90].plateNorm)).toMatchObject({ washedByName: 'Demo Personel', markedBy: 'demo-staff' });
  });

  it('yetkili için varsayılan yıkayan kendisidir; değiştirilirse kayıt o kişiye yazılır', async () => {
    const { store, vs, user } = await setup((vs) => vs[90].plate, 'yetkili');
    const select = await screen.findByLabelText('Yıkayan');
    expect((select as HTMLSelectElement).selectedOptions[0].textContent).toBe('Demo Yetkili');
    await user.selectOptions(select, 'Mehmet Usta');
    await user.click(screen.getByRole('button', { name: 'Kontrole geç' }));
    await completeWashCheck(user);
    await screen.findByText('71 / 100 yıkandı');
    const visits = firstValue<import('@ayt/shared').Visit[]>((cb) => store.watchVisits('2026-12-22', cb));
    expect(visits.find((v) => v.plateNorm === vs[90].plateNorm)).toMatchObject({ washedByName: 'Mehmet Usta', markedBy: 'demo-admin' });
  });

  it('yıkananlar listesinde yıkayanın adı görünür', async () => {
    const { user } = await setup((vs) => vs[90].plate);
    await user.click(await screen.findByRole('button', { name: 'Kontrole geç' }));
    await user.click(await screen.findByRole('button', { name: /Yıkananlar/ }));
    expect((await screen.findAllByText(/Demo Personel ·/)).length).toBeGreaterThan(0);
  });
});

describe('Kayıtsız araç', () => {
  async function unknown(as: 'yetkili' | 'personel') {
    const r = await setup(() => '06 ZZ 999', as);
    expect(await screen.findByText('06 ZZ 999 kayıtlı değil.')).toBeInTheDocument();
    expect(screen.getByText('Plaka yanlış okunduysa düzeltin ya da yeni aracı kaydedin.')).toBeInTheDocument();
    await r.user.click(screen.getByRole('button', { name: 'Bu aracı kaydet' }));
    const form = await screen.findByRole('dialog', { name: 'Yeni araç' });
    expect(within(form).getByLabelText('Plaka')).toHaveValue('06 ZZ 999');
    await r.user.type(within(form).getByLabelText('Sahibi / sorumlusu'), 'Mehmet');
    await r.user.click(within(form).getByRole('button', { name: 'Kaydet ve kontrole geç' }));
    await completeWashCheck(r.user);
    expect(await screen.findByText('71 / 101 yıkandı')).toBeInTheDocument();
    return firstValue<Vehicle[]>((cb) => r.store.watchVehicles(cb)).find((v) => v.plateNorm === '06ZZ999')!;
  }

  it('personel kayıtsız aracı kaydeder, kontrol açılır; araç personel ekledi diye işaretlenir', async () => {
    const v = await unknown('personel');
    expect(v).toMatchObject({ ownerName: 'Mehmet', active: true, addedBy: 'demo-staff', addedByName: 'Demo Personel', addedNotified: false });
    expect(v.washDays).toHaveLength(1);
  });

  it('yönetici kaydederse personel işareti olmaz', async () => {
    const v = await unknown('yetkili');
    expect(v.addedBy).toBeUndefined();
    expect(v.addedNotified).toBeUndefined();
  });

  it('elle yazılan kayıtsız plakada da kaydetme seçeneği çıkar', async () => {
    const { user } = await setup(() => new Error('ağ'));
    await user.type(await screen.findByLabelText('Plakayı yazın'), '06ZZ999');
    expect(screen.getByText('06 ZZ 999 kayıtlı değil.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bu aracı kaydet' })).toBeInTheDocument();
  });

  it('gün seçilmeden de kaydeder ve yıkanır (günü belirsiz araç); Yıkananlar\'da görünür', async () => {
    const { store, user } = await setup(() => '06 ZZ 999');
    await user.click(await screen.findByRole('button', { name: 'Bu aracı kaydet' }));
    const form = await screen.findByRole('dialog', { name: 'Yeni araç' });
    for (const b of within(form).getAllByRole('button', { pressed: true })) await user.click(b);
    await user.click(within(form).getByRole('button', { name: 'Kaydet ve kontrole geç' }));
    await completeWashCheck(user);
    expect(firstValue<Vehicle[]>((cb) => store.watchVehicles(cb)).find((v) => v.plateNorm === '06ZZ999')!.washDays).toEqual([]);
    await user.click(await screen.findByRole('button', { name: /Yıkananlar/ }));
    expect(await screen.findByText('06 ZZ 999')).toBeInTheDocument();
  });

  it('günü belirsiz kayıtlı araç her gün yıkanabilir', async () => {
    const store = await renderWithStore(<Today />);
    await store.saveVehicle({ plateNorm: '06ZZ999', plate: '06 ZZ 999', ownerName: 'X', ownerPhone: '', note: '',
      washDays: [], active: true, createdDate: '2026-12-01', deactivatedDate: null });
    store.readPlate = async () => '06 ZZ 999';
    await userEvent.setup().upload(await screen.findByLabelText('Plakayı çek'), new File(['x'], 'f.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByRole('button', { name: 'Kontrole geç' })).toBeInTheDocument();
    expect(screen.queryByText('Bu aracın bugün yıkama günü değil.')).toBeNull();
  });
});
