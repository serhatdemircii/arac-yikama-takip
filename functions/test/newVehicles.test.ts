import { beforeEach, describe, expect, it } from 'vitest';
import { runNewVehicleCheck } from '../src/newVehicles';
import { clearAll, db, fakeMessenger, vehicle } from './helpers';

beforeEach(async () => {
  await clearAll();
  await db.doc('users/admin1').set({ name: 'Y', role: 'admin', fcmTokens: ['tokA'] });
  await db.doc('users/staff1').set({ name: 'P', role: 'staff', fcmTokens: ['tokS'] });
  await db.doc('vehicles/34A11').set(vehicle('34A11', [2]));
  await db.doc('vehicles/06B22').set({ ...vehicle('06B22', [2]), plate: '06 B 22', addedBy: 'staff1', addedByName: 'Ali', addedNotified: false });
});

describe('runNewVehicleCheck', () => {
  it('personelin eklediği aracı yöneticiye bir kez bildirir', async () => {
    const m = fakeMessenger();
    expect(await runNewVehicleCheck(db, m)).toEqual({ notified: 1 });
    expect(m.calls).toHaveLength(1);
    expect(m.calls[0].tokens).toEqual(['tokA']);
    expect(m.calls[0].notification).toEqual({ title: 'Yeni araç eklendi', body: '06 B 22 (Ali)' });
    expect(m.calls[0].data).toEqual({ url: '/araclar' });
    expect((await db.doc('vehicles/06B22').get()).data()!.addedNotified).toBe(true);
    expect(await runNewVehicleCheck(db, m)).toEqual({ notified: 0 });
    expect(m.calls).toHaveLength(1);
  });
  it('bildirilecek araç yoksa göndermez', async () => {
    await db.doc('vehicles/06B22').update({ addedNotified: true });
    const m = fakeMessenger();
    expect(await runNewVehicleCheck(db, m)).toEqual({ notified: 0 });
    expect(m.calls).toHaveLength(0);
  });
});
