import { beforeEach, describe, expect, it } from 'vitest';
import { createUserCore, setRoleCore } from '../src/users';
import { auth, clearAll, db } from './helpers';

beforeEach(async () => {
  await clearAll();
  const list = await auth.listUsers();
  await Promise.all(list.users.map((u) => auth.deleteUser(u.uid)));
  await db.doc('users/admin1').set({ name: 'Y', role: 'admin', fcmTokens: [] });
  await db.doc('users/staff1').set({ name: 'P', role: 'staff', fcmTokens: [] });
});

const input = { email: 'yeni@ornek.com', password: 'gizli123', name: 'Yeni Kişi', role: 'staff' as const };

describe('createUserCore', () => {
  it('personel çağırırsa reddedilir', async () => {
    await expect(createUserCore(auth, db, 'staff1', input)).rejects.toMatchObject({ code: 'permission-denied' });
  });
  it('yetkili kullanıcı oluşturur', async () => {
    const { uid } = await createUserCore(auth, db, 'admin1', input);
    expect((await auth.getUser(uid)).email).toBe('yeni@ornek.com');
    expect((await db.doc(`users/${uid}`).get()).data()).toEqual({ name: 'Yeni Kişi', role: 'staff', fcmTokens: [] });
  });
  it('yeni kullanıcı yıkayan listesine eklenir', async () => {
    const { uid } = await createUserCore(auth, db, 'admin1', input);
    expect((await db.doc(`washers/${uid}`).get()).data()).toEqual({ name: 'Yeni Kişi', active: true });
  });
  it('geçersiz rol reddedilir', async () => {
    await expect(createUserCore(auth, db, 'admin1', { ...input, role: 'boss' as never })).rejects.toMatchObject({ code: 'invalid-argument' });
  });
});

describe('setRoleCore', () => {
  it('yetkili rol değiştirir, personel değiştiremez', async () => {
    await expect(setRoleCore(db, 'staff1', { uid: 'staff1', role: 'admin' })).rejects.toMatchObject({ code: 'permission-denied' });
    await setRoleCore(db, 'admin1', { uid: 'staff1', role: 'admin' });
    expect((await db.doc('users/staff1').get()).data()!.role).toBe('admin');
  });
});
