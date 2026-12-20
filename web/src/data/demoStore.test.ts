import { describe, expect, it } from 'vitest';
import { createDemoStore } from './demoStore';
import { DEFAULT_CHECKLIST, istanbulDate, summarizeDay } from '@ayt/shared';
import type { Vehicle, Visit } from '@ayt/shared';

const NOW = new Date('2026-12-22T10:00:00+03:00'); // Salı

function first<T>(watch: (cb: (v: T) => void) => () => void): T {
  let got!: T;
  watch((v) => { got = v; })();
  return got;
}

describe('demo veri katmanı', () => {
  it('100 örnek araçla başlar', () => {
    const s = createDemoStore(() => NOW);
    expect(first<Vehicle[]>((cb) => s.watchVehicles(cb))).toHaveLength(100);
  });

  it('bugün için yaklaşık %70 gelmiş durumda başlar', () => {
    const s = createDemoStore(() => NOW);
    const today = istanbulDate(NOW);
    const vs = first<Vehicle[]>((cb) => s.watchVehicles(cb));
    const visits = first<Visit[]>((cb) => s.watchVisits(today, cb));
    const sum = summarizeDay(vs, { date: today, holiday: false }, visits);
    expect(sum.expected).toBeGreaterThan(0);
    expect(sum.arrived / sum.expected).toBeGreaterThan(0.5);
    expect(sum.arrived).toBeLessThan(sum.expected);
  });

  it('geldi işaretleme kalıcıdır ve tekrar sayılmaz', async () => {
    const s = createDemoStore(() => NOW);
    const today = istanbulDate(NOW);
    await s.markArrived(today, '06ZZ999', 'u');
    await s.markArrived(today, '06ZZ999', 'u');
    const again = createDemoStore(() => NOW);
    const vs = first<Visit[]>((cb) => again.watchVisits(today, cb)).filter((v) => v.plateNorm === '06ZZ999');
    expect(vs).toHaveLength(1);
    await again.unmarkArrived(today, '06ZZ999', 'u');
    expect(first<Visit[]>((cb) => again.watchVisits(today, cb)).some((v) => v.plateNorm === '06ZZ999')).toBe(false);
  });

  it('yetkili ve personel olarak girilebilir', async () => {
    const s = createDemoStore(() => NOW);
    let user: unknown = 'x';
    s.onAuth((u) => { user = u; });
    expect(user).toBeNull();
    await s.signIn('personel', '');
    expect(user).toMatchObject({ role: 'staff' });
    await s.signIn('yetkili', '');
    expect(user).toMatchObject({ role: 'admin' });
  });
});

it('yeniden aktif edilen araç pasif günlerinde beklenmez (demo katmanı)', async () => {
  const s = createDemoStore(() => NOW);
  const v = first<Vehicle[]>((cb) => s.watchVehicles(cb))[0];
  await s.deactivateVehicle(v.plateNorm, '2026-12-01');
  await s.reactivateVehicle(v.plateNorm, '2026-12-22');
  const back = first<Vehicle[]>((cb) => s.watchVehicles(cb)).find((x) => x.plateNorm === v.plateNorm)!;
  expect(back.inactivePeriods).toEqual([{ from: '2026-12-01', to: '2026-12-21' }]);
});

it('readPlate tarayıcı okuyucusunun metnini döndürür', async () => {
  const s = createDemoStore(() => NOW, { ocr: async (b) => `oku:${b.size}` });
  expect(await s.readPlate(new Blob(['abc']))).toBe('oku:3');
});

it('yıkama kaydı km ve maddeleri saklar; ayarlar birleştirilerek kaydedilir', async () => {
    const s = createDemoStore(() => NOW);
    const today = istanbulDate(NOW);
    const vs = first<Vehicle[]>((cb) => s.watchVehicles(cb));
    const done = new Set(first<Visit[]>((cb) => s.watchVisits(today, cb)).map((v) => v.plateNorm));
    const v = vs.find((x) => !done.has(x.plateNorm))!;
    await s.markArrived(today, v.plateNorm, 'u1', { uid: 'u1', name: 'Ali' }, { km: 1200, checks: ['Dış yıkama'] });
    expect(first<Visit[]>((cb) => s.watchVisits(today, cb)).find((x) => x.plateNorm === v.plateNorm)).toMatchObject({ km: 1200, checks: ['Dış yıkama'] });
    expect(s.lastKm!(v.plateNorm, '2027-01-01')).toBe(1200);
    await s.saveSettings({ notifyTime: '19:00' });
    expect(first<{ checklist: string[] }>((cb) => s.watchSettings(cb)).checklist).toEqual(DEFAULT_CHECKLIST);
});
