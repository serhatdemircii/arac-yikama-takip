import { beforeEach, describe, expect, it } from 'vitest';
import { runPhoneChanges } from '../src/telDegisim';
import { auth, clearAll, db } from './helpers';

const email = (p: string) => `9${p}@tel.yikamatakip.app`;

beforeEach(async () => {
  await clearAll();
  for (const d of (await db.collection('telDegisim').get()).docs) await d.ref.delete();
  for (const u of (await auth.listUsers()).users) await auth.deleteUser(u.uid);
  await auth.createUser({ uid: 'u1', email: email('05331112233'), password: 'gizli123' });
  await db.doc('users/u1').set({ name: 'Ali', role: 'staff', fcmTokens: [], phone: '05331112233' });
});

describe('telefon numarası değişikliği', () => {
  it('istenen numara giriş hesabına ve kullanıcı kaydına yazılır, istek silinir', async () => {
    await db.doc('telDegisim/u1').set({ phone: '05447778899', by: 'a', at: new Date() });
    expect(await runPhoneChanges(db, auth)).toEqual({ done: 1, failed: 0 });
    expect((await auth.getUser('u1')).email).toBe(email('05447778899'));
    expect((await db.doc('users/u1').get()).data()!.phone).toBe('05447778899');
    expect((await db.doc('telDegisim/u1').get()).exists).toBe(false);
  });

  it('numara başka hesapta kayıtlıysa değiştirmez, isteğe hata yazar', async () => {
    await auth.createUser({ uid: 'u2', email: email('05447778899'), password: 'gizli123' });
    await db.doc('telDegisim/u1').set({ phone: '05447778899', by: 'a', at: new Date() });
    expect(await runPhoneChanges(db, auth)).toEqual({ done: 0, failed: 1 });
    expect((await auth.getUser('u1')).email).toBe(email('05331112233'));
    expect((await db.doc('telDegisim/u1').get()).data()!.error).toBe('Bu numara başka bir hesapta kayıtlı.');
  });

  it('hata yazılmış istek tekrar denenmez; geçersiz numara ve silinmiş hesap isteği temizlenir', async () => {
    await db.doc('telDegisim/u1').set({ phone: '05447778899', by: 'a', at: new Date(), error: 'x' });
    await db.doc('telDegisim/yok').set({ phone: '05447778899', by: 'a', at: new Date() });
    expect(await runPhoneChanges(db, auth)).toEqual({ done: 0, failed: 1 });
    expect((await db.doc('telDegisim/u1').get()).data()!.error).toBe('x');
    expect((await db.doc('telDegisim/yok').get()).exists).toBe(false);
  });
});
