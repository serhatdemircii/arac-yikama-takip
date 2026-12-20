import { describe, expect, it } from 'vitest';
import { DEFAULT_CHECKLIST } from '@ayt/shared';
import type { Vehicle, Visit, Washer } from '@ayt/shared';
import type { Settings } from './store';
import { createLocalStore, memoryPersist } from './localStore';
import type { AppUser, DataStore } from './store';

const NOW = new Date('2026-12-22T10:00:00+03:00');
const TODAY = '2026-12-22';
const car: Vehicle = {
  plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'Ayşe', ownerPhone: '05321112233', note: '',
  washDays: [2], active: true, createdDate: '2026-12-01', deactivatedDate: null,
};

function last<T>(watch: (cb: (v: T) => void) => () => void): T {
  let got!: T; watch((v) => { got = v; })(); return got;
}
const user = (s: DataStore) => last<AppUser | null>((cb) => s.onAuth(cb));
const washers = (s: DataStore) => last<Washer[]>((cb) => s.watchWashers(cb));
const make = (persist = memoryPersist()) => createLocalStore({ persist, clock: () => NOW });

describe('yerel (tek cihaz) veri katmanı', () => {
  it('boş başlar; giriş gerekmez, cihaz personel olarak açılır', async () => {
    const s = await make();
    expect(s.kind).toBe('local');
    expect(last<Vehicle[]>((cb) => s.watchVehicles(cb))).toEqual([]);
    expect(user(s)).toMatchObject({ uid: 'tablet', role: 'staff' });
    expect(s.hasPin!()).toBe(false);
  });

  it('veriler kalıcıdır: uygulama yeniden açılınca durur', async () => {
    const p = memoryPersist();
    const s = await make(p);
    await s.saveVehicle(car);
    await s.saveWasher!({ name: 'Mehmet', active: true });
    const again = await make(p);
    expect(last<Vehicle[]>((cb) => again.watchVehicles(cb))).toEqual([car]);
    expect(washers(again).map((w) => w.name)).toEqual(['Mehmet']);
  });

  it('yönetici PIN: belirlenir, kilitlenir, yanlış PIN açmaz, doğru PIN açar', async () => {
    const s = await make();
    await expect(s.setPin!('12a4')).rejects.toThrow('4 rakam');
    await s.setPin!('2468');
    expect(user(s)?.role).toBe('admin');
    s.lock!();
    expect(user(s)?.role).toBe('staff');
    expect(await s.unlock!('1111')).toBe(false);
    expect(user(s)?.role).toBe('staff');
    expect(await s.unlock!('2468')).toBe(true);
    expect(user(s)?.role).toBe('admin');
  });

  it('PIN düz metin olarak saklanmaz', async () => {
    const p = memoryPersist();
    const s = await make(p);
    await s.setPin!('2468');
    expect(p.data).not.toContain('2468');
  });

  it('personel eklenir, adı düzeltilir, pasif yapılır', async () => {
    const s = await make();
    const m = await s.saveWasher!({ name: 'Mehmet', active: true });
    await s.saveWasher!({ ...m, name: 'Mehmet Usta' });
    await s.saveWasher!({ name: 'Ali', active: true });
    await s.saveWasher!({ ...m, name: 'Mehmet Usta', active: false });
    expect(washers(s)).toEqual([
      { uid: m.uid, name: 'Mehmet Usta', active: false },
      expect.objectContaining({ name: 'Ali', active: true }),
    ]);
  });

  it('yıkayan seçilmeden işaretlenemez; seçilen yıkayan hatırlanır ve kayda yazılır', async () => {
    const s = await make();
    await s.saveVehicle(car);
    await expect(s.markArrived(TODAY, car.plateNorm, 'tablet')).rejects.toThrow('Önce yıkayanı seçin');
    const ali = await s.saveWasher!({ name: 'Ali', active: true });
    s.setCurrentWasher!(ali.uid);
    expect(last<{ currentWasher: string | null }>((cb) => s.watchLocal!(cb)).currentWasher).toBe(ali.uid);
    await s.markArrived(TODAY, car.plateNorm, 'tablet');
    const [v] = last<{ washedBy?: string; washedByName?: string }[]>((cb) => s.watchVisits(TODAY, cb));
    expect(v).toMatchObject({ washedBy: ali.uid, washedByName: 'Ali' });
  });

  it('yedek alınır ve başka cihaza yüklenir; yedekte PIN yoktur', async () => {
    const s = await make();
    await s.setPin!('2468');
    await s.saveVehicle(car);
    const ali = await s.saveWasher!({ name: 'Ali', active: true });
    await s.markArrived(TODAY, car.plateNorm, 'tablet', { uid: ali.uid, name: 'Ali' });
    const backup = s.exportBackup!();
    expect(backup).not.toMatch(/pin/i);
    expect(last<{ lastBackupAt: string | null }>((cb) => s.watchLocal!(cb)).lastBackupAt).toBe(NOW.toISOString());

    const other = await make();
    await other.setPin!('1357');
    await other.importBackup!(backup);
    expect(last<Vehicle[]>((cb) => other.watchVehicles(cb))).toEqual([car]);
    expect(last<unknown[]>((cb) => other.watchVisits(TODAY, cb))).toHaveLength(1);
    expect(washers(other).map((w) => w.name)).toEqual(['Ali']);
    other.lock!();
    expect(await other.unlock!('1357')).toBe(true);
  });

  it('bozuk ya da başka bir dosya yedek olarak yüklenmez; mevcut veri bozulmaz', async () => {
    const s = await make();
    await s.setPin!('2468');
    await s.saveVehicle(car);
    await expect(s.importBackup!('merhaba')).rejects.toThrow('Yıkama Takip yedeği değil');
    await expect(s.importBackup!(JSON.stringify({ app: 'baska' }))).rejects.toThrow('Yıkama Takip yedeği değil');
    expect(last<Vehicle[]>((cb) => s.watchVehicles(cb))).toEqual([car]);
  });

  it('yedek yükleme yalnız yönetici kilidi açıkken yapılır', async () => {
    const s = await make();
    await s.setPin!('2468');
    const backup = s.exportBackup!();
    s.lock!();
    await expect(s.importBackup!(backup)).rejects.toThrow('Yönetici');
  });

  it('bozuk veri dosyası: boş açılır, bozuk dosya ayrıca saklanır ve uyarı verilir', async () => {
    const quarantined: string[] = [];
    const p = { ...memoryPersist('{"vehicles": [ yarım'), async quarantine(raw: string) { quarantined.push(raw); } };
    const s = await createLocalStore({ persist: p, clock: () => NOW });
    expect(quarantined).toEqual(['{"vehicles": [ yarım']);
    expect(last<{ problem: string | null }>((cb) => s.watchLocal!(cb)).problem).toMatch(/okunamadı/);
  });

  it('kayıt başarısız olursa işlem hata verir ve uyarı gösterilir; sonraki kayıt yine denenir', async () => {
    let fail = true;
    const p = memoryPersist();
    const persist = { load: p.load, async save(d: string) { if (fail) throw new Error('disk dolu'); p.data = d; } };
    const s = await createLocalStore({ persist, clock: () => NOW });
    await expect(s.saveVehicle(car)).rejects.toThrow();
    expect(last<{ problem: string | null }>((cb) => s.watchLocal!(cb)).problem).toMatch(/kaydedilemedi/);
    fail = false;
    await s.saveWasher!({ name: 'Mehmet', active: true });
    expect(p.data).toContain('34ABC123');
    expect(last<{ problem: string | null }>((cb) => s.watchLocal!(cb)).problem).toBeNull();
  });

  it('yıkama kaydı km ve yapılan maddeleri saklar; önceki km bulunur', async () => {
    const p = memoryPersist();
    const s = await make(p);
    await s.saveWasher!({ name: 'Ali', active: true });
    const ali = washers(s)[0];
    await s.markArrived('2026-12-15', car.plateNorm, 'tablet', ali, { km: 85400, checks: ['İç yıkama'] });
    await s.markArrived(TODAY, car.plateNorm, 'tablet', ali, { km: 86100, checks: ['İç yıkama', 'Dış yıkama'] });
    const again = await make(p);
    expect(last<Visit[]>((cb) => again.watchVisits(TODAY, cb))[0]).toMatchObject({ km: 86100, checks: ['İç yıkama', 'Dış yıkama'] });
    expect(again.lastKm!(car.plateNorm, TODAY)).toBe(85400);
    expect(again.lastKm!(car.plateNorm, '2026-12-23')).toBe(86100);
    expect(again.lastKm!('YOK', TODAY)).toBeNull();
  });

  it('kontrol listesi: eski veride varsayılan maddeler; bildirim saati kaydı listeyi silmez', async () => {
    const old = JSON.stringify({ version: 1, vehicles: [], visits: [], holidays: [], washers: [], settings: { notifyTime: '18:00' }, pin: null });
    const s = await make(memoryPersist(old));
    const settings = () => last<Settings>((cb) => s.watchSettings(cb));
    expect(settings().checklist).toEqual(DEFAULT_CHECKLIST);
    await s.saveSettings({ checklist: ['Dış yıkama'] });
    await s.saveSettings({ notifyTime: '19:00' });
    expect(settings()).toEqual({ notifyTime: '19:00', checklist: ['Dış yıkama'] });
  });
});
