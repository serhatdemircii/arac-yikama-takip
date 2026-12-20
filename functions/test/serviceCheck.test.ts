import { beforeEach, describe, expect, it } from 'vitest';
import { runServiceCheck } from '../src/serviceCheck';
import { clearAll, db, fakeMessenger, vehicle, visit } from './helpers';

const now = new Date('2026-12-22T10:00:00+03:00');
const withKm = (date: string, plate: string, km: number) => ({ ...visit(date, plate), km });

beforeEach(async () => {
  await clearAll();
  await db.doc('users/admin1').set({ name: 'Y', role: 'admin', fcmTokens: ['tokA', 'bad'] });
  await db.doc('users/staff1').set({ name: 'P', role: 'staff', fcmTokens: ['tokS'] });
  await db.doc('vehicles/34A11').set({ ...vehicle('34A11', [2]), plate: '34 A 11', lastServiceKm: 40000 });
});

describe('runServiceCheck', () => {
  it('bakıma uyarı mesafesi kalınca yöneticilere bir kez bildirir', async () => {
    await db.doc('visits/2026-12-22_34A11').set(withKm('2026-12-22', '34A11', 49200));
    const m = fakeMessenger(['bad']);
    expect(await runServiceCheck(db, m, now)).toEqual({ notified: 1 });
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0].tokens.sort()).toEqual(['bad', 'tokA']);
    expect(m.calls[0].notification).toEqual({ title: 'Bakım uyarısı', body: '34 A 11: bakıma 800 km kaldı' });
    expect(m.calls[0].data).toEqual({ url: '/araclar' });
    expect((await db.doc('bakim/34A11').get()).data()).toMatchObject({ km: 49200, notified: { nextKm: 50000, level: 'soon' } });
    expect((await db.doc('users/admin1').get()).data()!.fcmTokens).toEqual(['tokA']);
    expect(await runServiceCheck(db, m, now)).toEqual({ notified: 0 });
    expect(m.calls).toHaveLength(1);
  });

  it('bakım km geçilince tekrar bildirir; bakım yapılınca sıfırlanır', async () => {
    await db.doc('visits/2026-12-21_34A11').set(withKm('2026-12-21', '34A11', 49200));
    const m = fakeMessenger();
    await runServiceCheck(db, m, now);
    await db.doc('visits/2026-12-22_34A11').set(withKm('2026-12-22', '34A11', 50100));
    await runServiceCheck(db, m, now);
    expect(m.calls[1].notification?.body).toBe('34 A 11: bakım zamanı geldi');
    await db.doc('vehicles/34A11').update({ lastServiceKm: 50100 });
    expect(await runServiceCheck(db, m, now)).toEqual({ notified: 0 });
    expect((await db.doc('bakim/34A11').get()).data()!.notified).toBeUndefined();
  });

  it('son bakım km yoksa bildirmez ama son km yazılır', async () => {
    await db.doc('vehicles/34A22').set({ ...vehicle('34A22', [2]) });
    await db.doc('visits/2026-12-22_34A22').set(withKm('2026-12-22', '34A22', 99999));
    const m = fakeMessenger();
    expect(await runServiceCheck(db, m, now)).toEqual({ notified: 0 });
    expect((await db.doc('bakim/34A22').get()).data()).toMatchObject({ km: 99999 });
  });

  it('daha küçük okunan km son km yi geri götürmez', async () => {
    await db.doc('bakim/34A11').set({ km: 45000 });
    await db.doc('visits/2026-12-22_34A11').set(withKm('2026-12-22', '34A11', 4500));
    await runServiceCheck(db, fakeMessenger(), now);
    expect((await db.doc('bakim/34A11').get()).data()!.km).toBe(45000);
  });

  it('pasif araç bildirilmez; dünden eski yıkamalar okunmaz (Spark okuma kotası)', async () => {
    await db.doc('vehicles/34A11').update({ active: false });
    await db.doc('visits/2026-12-22_34A11').set(withKm('2026-12-22', '34A11', 49900));
    await db.doc('vehicles/34A33').set({ ...vehicle('34A33', [2]), lastServiceKm: 0 });
    await db.doc('visits/2026-12-20_34A33').set(withKm('2026-12-20', '34A33', 9900));
    const m = fakeMessenger();
    expect(await runServiceCheck(db, m, now)).toEqual({ notified: 0 });
  });

  it('ayarlardaki aralık ve uyarı mesafesi kullanılır; birden çok araç tek bildirimde', async () => {
    await db.doc('settings/app').set({ serviceIntervalKm: 5000, serviceWarnKm: 500 });
    await db.doc('vehicles/34A22').set({ ...vehicle('34A22', [2]), plate: '34 A 22', lastServiceKm: 1000 });
    await db.doc('visits/2026-12-22_34A11').set(withKm('2026-12-22', '34A11', 44600));
    await db.doc('visits/2026-12-22_34A22').set(withKm('2026-12-22', '34A22', 6000));
    const m = fakeMessenger();
    expect(await runServiceCheck(db, m, now)).toEqual({ notified: 2 });
    expect(m.calls[0].notification?.body).toBe('34 A 11: bakıma 400 km kaldı\n34 A 22: bakım zamanı geldi');
  });
});
