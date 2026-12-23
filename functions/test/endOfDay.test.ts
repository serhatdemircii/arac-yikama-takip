import { beforeEach, describe, expect, it } from 'vitest';
import { runEndOfDay } from '../src/endOfDay';
import { clearAll, db, fakeMessenger, vehicle, visit } from './helpers';

// 2026-12-22 Salı. İstanbul = UTC+3
const at = (hhmm: string) => new Date(`2026-12-22T${hhmm}:00+03:00`);

beforeEach(async () => {
  await clearAll();
  await db.doc('users/admin1').set({ name: 'Y', role: 'admin', fcmTokens: ['tokA', 'bad'] });
  await db.doc('users/staff1').set({ name: 'P', role: 'staff', fcmTokens: ['tokS'] });
  await db.doc('vehicles/34A11').set(vehicle('34A11', [2]));
  await db.doc('vehicles/34A22').set(vehicle('34A22', [2]));
  await db.doc('vehicles/34A33').set({ ...vehicle('34A33', [3]), atServiceSince: '2026-12-20' });
  await db.doc('visits/2026-12-22_34A11').set(visit('2026-12-22', '34A11'));
});

describe('runEndOfDay', () => {
  it('bildirim saatinden önce bir şey yapmaz', async () => {
    const m = fakeMessenger();
    expect(await runEndOfDay(db, m, at('17:59'))).toBe('not_yet');
    expect(m.calls).toHaveLength(0);
  });

  it('18:00’de özeti yazar ve yalnız yetkililere tam metinle gönderir', async () => {
    const m = fakeMessenger();
    expect(await runEndOfDay(db, m, at('18:00'))).toBe('sent');
    const day = (await db.doc('days/2026-12-22').get()).data()!;
    expect(day.summary).toEqual({ date: '2026-12-22', expected: 2, arrived: 1, missing: ['34A22'], holiday: false, inService: 1, washedToday: 1 });
    expect(day.notifiedAt).toBeDefined();
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0].tokens.sort()).toEqual(['bad', 'tokA']);
    expect(m.calls[0].notification).toEqual({ title: 'Günlük yıkama özeti', body: 'Bu hafta 1/2 araç yıkandı, 1 araç kaldı. Bugün 1 araç yıkandı. 1 araç serviste.' });
    expect(m.calls[0].data).toEqual({ url: '/gun/2026-12-22' });
  });

  it('aynı gün ikinci kez göndermez', async () => {
    const m = fakeMessenger();
    await runEndOfDay(db, m, at('18:00'));
    expect(await runEndOfDay(db, m, at('18:15'))).toBe('already_sent');
    expect(m.calls).toHaveLength(1);
  });

  it('hafta içinde (pazartesi) yıkanan da sayılır; herkes yıkandıysa olumlu mesaj; geçen hafta sayılmaz', async () => {
    await db.doc('visits/2026-12-21_34A22').set(visit('2026-12-21', '34A22'));
    await db.doc('visits/2026-12-20_34A11').set(visit('2026-12-20', '34A11'));
    const m = fakeMessenger();
    await runEndOfDay(db, m, at('18:00'));
    expect(m.calls[0].notification?.body).toBe('Bu hafta tüm araçlar yıkandı (2/2). Bugün 1 araç yıkandı. 1 araç serviste.');
  });

  it('tatilde özet yazılır, mesaj gitmez', async () => {
    await db.doc('days/2026-12-22').set({ holiday: true });
    const m = fakeMessenger();
    await runEndOfDay(db, m, at('18:00'));
    expect((await db.doc('days/2026-12-22').get()).data()!.summary.holiday).toBe(true);
    expect(m.calls).toHaveLength(0);
  });

  it('ayarlanmış bildirim saatine uyar', async () => {
    await db.doc('settings/app').set({ notifyTime: '17:30' });
    const m = fakeMessenger();
    expect(await runEndOfDay(db, m, at('17:45'))).toBe('sent');
  });

  it('geçersiz jetonu kullanıcıdan siler', async () => {
    await runEndOfDay(db, fakeMessenger(['bad']), at('18:00'));
    expect((await db.doc('users/admin1').get()).data()!.fcmTokens).toEqual(['tokA']);
  });
});
