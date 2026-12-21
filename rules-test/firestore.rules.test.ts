import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, addDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { istanbulDate, dayKeyOf, addDays } from '../shared/src/schedule';

let env: RulesTestEnvironment;
const today = istanbulDate(new Date());
const yesterday = addDays(today, -1);

beforeAll(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':');
  env = await initializeTestEnvironment({
    projectId: 'demo-ayt',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host, port: Number(port) },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/staff1'), { name: 'Personel', role: 'staff', fcmTokens: [] });
    await setDoc(doc(db, 'users/admin1'), { name: 'Yetkili', role: 'admin', fcmTokens: [] });
    await setDoc(doc(db, 'vehicles/34ABC123'), { plateNorm: '34ABC123' });
    await setDoc(doc(db, 'washers/staff1'), { name: 'Personel', active: true });
    await setDoc(doc(db, 'washers/staff2'), { name: 'Personel 2', active: true });
  });
});

const staff = () => env.authenticatedContext('staff1').firestore();
const admin = () => env.authenticatedContext('admin1').firestore();
const visitData = (date: string, by: string) =>
  ({ date, dayKey: dayKeyOf(date), plateNorm: '34ABC123', markedAt: serverTimestamp(), markedBy: by });

describe('firestore kuralları', () => {
  it('kendi kendine kayıt olan (users belgesi olmayan) hesap hiçbir şeye erişemez', async () => {
    const stranger = env.authenticatedContext('stranger').firestore();
    await assertFails(getDoc(doc(stranger, 'vehicles/34ABC123')));
    await assertFails(setDoc(doc(stranger, `visits/${today}_34ABC123`), visitData(today, 'stranger')));
    await assertFails(addDoc(collection(stranger, 'audit'), { by: 'stranger', at: serverTimestamp(), action: 'visit_add', date: today, plateNorm: '34ABC123' }));
  });
  it('personel dayKey değerini sahteleyerek geçmiş güne yazamaz', async () => {
    await assertFails(setDoc(doc(staff(), `visits/${yesterday}_34ABC123`), { ...visitData(yesterday, 'staff1'), dayKey: dayKeyOf(today) }));
  });
  it('henüz üye olmayan hesap kendi (olmayan) kullanıcı belgesini okuyabilir, başkasınınkini okuyamaz', async () => {
    const yeni = env.authenticatedContext('yeni').firestore();
    await assertSucceeds(getDoc(doc(yeni, 'users/yeni')));
    await assertFails(getDoc(doc(yeni, 'users/staff1')));
  });
  it('personel yalnız yeni araç ekler (kendi adıyla); var olanı değiştiremez, silemez', async () => {
    const yeni = { plateNorm: '06AB1234', plate: '06 AB 1234', ownerName: 'Ali', ownerPhone: '', washDays: [1], note: '',
      active: true, createdDate: today, deactivatedDate: null, addedBy: 'staff1', addedByName: 'Personel', addedNotified: false };
    await assertFails(setDoc(doc(staff(), 'vehicles/06AB1234'), { ...yeni, addedBy: 'staff2' }));
    await assertFails(setDoc(doc(staff(), 'vehicles/06AB1234'), { ...yeni, addedNotified: true }));
    await assertFails(setDoc(doc(staff(), 'vehicles/06AB1234'), { ...yeni, lastServiceKm: 5 }));
    await assertFails(setDoc(doc(staff(), 'vehicles/06AB9999'), yeni));
    await assertFails(setDoc(doc(staff(), 'vehicles/06AB1234'), { ...yeni, active: false }));
    await assertSucceeds(setDoc(doc(staff(), 'vehicles/06AB5678'), { ...yeni, plateNorm: '06AB5678', washDays: [] }));
    await assertSucceeds(setDoc(doc(staff(), 'vehicles/06AB1234'), yeni));
    await assertFails(setDoc(doc(staff(), 'vehicles/06AB1234'), { ...yeni, ownerName: 'Veli' }));
    await assertFails(setDoc(doc(staff(), 'vehicles/34ABC123'), { ...yeni, plateNorm: '34ABC123', plate: '34 ABC 123' }));
    await assertFails(deleteDoc(doc(staff(), 'vehicles/06AB1234')));
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'vehicles/07AB1234'), { ...yeni, plateNorm: '07AB1234' }));
  });
  it('yıkama fotoğrafı: personel bugün kendi adıyla yazar ve geri alır; yönetici ve bugün kendi çektiği personel okur', async () => {
    const jpg = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
    const foto = (date: string, by: string, data = jpg) => ({ data, date, dayKey: dayKeyOf(date), plateNorm: '34ABC123', by, at: serverTimestamp() });
    const id = `fotolar/${today}_34ABC123`;
    await assertFails(setDoc(doc(staff(), id), foto(today, 'staff2')));
    await assertFails(setDoc(doc(staff(), `fotolar/${yesterday}_34ABC123`), foto(yesterday, 'staff1')));
    await assertFails(setDoc(doc(staff(), id), foto(today, 'staff1', 'data:image/png;base64,AAAA')));
    await assertFails(setDoc(doc(staff(), id), foto(today, 'staff1', 'data:image/jpeg;base64,' + 'A'.repeat(260000))));
    await assertFails(setDoc(doc(staff(), id), { ...foto(today, 'staff1'), baska: 1 }));
    await assertFails(setDoc(doc(staff(), `fotolar/${today}_06AB1234`), foto(today, 'staff1')));
    await assertSucceeds(setDoc(doc(staff(), id), foto(today, 'staff1')));
    // personel yalnız kendi bugünkü fotoğrafını okur (plaka düzeltmede taşımak için)
    await assertSucceeds(getDoc(doc(staff(), id)));
    await assertFails(getDoc(doc(env.authenticatedContext('staff2').firestore(), id)));
    await assertSucceeds(getDoc(doc(admin(), id)));
    await assertSucceeds(deleteDoc(doc(staff(), id)));
    await assertSucceeds(setDoc(doc(admin(), `fotolar/${yesterday}_34ABC123`), foto(yesterday, 'admin1')));
    await assertFails(deleteDoc(doc(staff(), `fotolar/${yesterday}_34ABC123`)));
    await assertSucceeds(deleteDoc(doc(admin(), `fotolar/${yesterday}_34ABC123`)));
    await assertSucceeds(deleteDoc(doc(staff(), `fotolar/${today}_34ABC999`)));
  });
  it('günlük atamayı yalnız yönetici yazar, üyeler okur', async () => {
    const a = { '34ABC123': { uid: 'staff1', name: 'Personel' } };
    await assertFails(setDoc(doc(staff(), `atama/${today}`), a));
    await assertSucceeds(setDoc(doc(admin(), `atama/${today}`), a));
    await assertSucceeds(getDoc(doc(staff(), `atama/${today}`)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), `atama/${today}`)));
  });
  it('telefon değişikliği isteğini yalnız yönetici yazar/okur; numara ve kişi denetlenir', async () => {
    const req = (by: string, phone = '05331112233') => ({ phone, by, at: serverTimestamp() });
    await assertFails(setDoc(doc(staff(), 'telDegisim/staff1'), req('staff1')));
    await assertFails(getDoc(doc(staff(), 'telDegisim/staff1')));
    await assertFails(setDoc(doc(admin(), 'telDegisim/staff1'), req('admin1', '0212 111')));
    await assertFails(setDoc(doc(admin(), 'telDegisim/staff1'), req('staff1')));
    await assertFails(setDoc(doc(admin(), 'telDegisim/yok'), req('admin1')));
    await assertFails(setDoc(doc(admin(), 'telDegisim/staff1'), { ...req('admin1'), x: 1 }));
    await assertSucceeds(setDoc(doc(admin(), 'telDegisim/staff1'), req('admin1')));
    await assertSucceeds(getDoc(doc(admin(), 'telDegisim/staff1')));
    await assertSucceeds(deleteDoc(doc(admin(), 'telDegisim/staff1')));
  });
  it('bakım takibini üyeler okur, girişsiz okunmaz, yönetici dahil kimse yazamaz', async () => {
    await assertSucceeds(getDoc(doc(staff(), 'bakim/34ABC123')));
    await assertSucceeds(getDoc(doc(admin(), 'bakim/34ABC123')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'bakim/34ABC123')));
    await assertFails(setDoc(doc(admin(), 'bakim/34ABC123'), { km: 1 }));
    await assertFails(setDoc(doc(staff(), 'bakim/34ABC123'), { km: 1 }));
  });
  it('sürüm bilgisini herkes okur (giriş ekranında güncelleme), kimse yazamaz', async () => {
    await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'meta/surum')));
    await assertFails(setDoc(doc(admin(), 'meta/surum'), { versionCode: 9 }));
  });
  it('kurum logosunu herkes okur; yalnız yönetici, makul boyutta resim olarak yazar ya da siler', async () => {
    const png = 'data:image/png;base64,' + 'A'.repeat(1000);
    await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'meta/logo')));
    await assertFails(setDoc(doc(staff(), 'meta/logo'), { data: png }));
    await assertSucceeds(setDoc(doc(admin(), 'meta/logo'), { data: png }));
    await assertFails(setDoc(doc(admin(), 'meta/logo'), { data: 'data:image/png;base64,' + 'A'.repeat(400000) }));
    await assertFails(setDoc(doc(admin(), 'meta/logo'), { data: 'javascript:alert(1)' }));
    await assertFails(setDoc(doc(admin(), 'meta/logo'), { data: png, baska: 1 }));
    await assertSucceeds(deleteDoc(doc(admin(), 'meta/logo')));
  });
  it('personel geçmiş ziyareti önce dayKey güncelleyip sonra silemez', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `visits/${yesterday}_34ABC123`), { date: yesterday, dayKey: dayKeyOf(yesterday), plateNorm: '34ABC123', markedBy: 'admin1', markedAt: serverTimestamp() });
    });
    const ref = doc(staff(), `visits/${yesterday}_34ABC123`);
    await assertFails(setDoc(ref, { ...visitData(yesterday, 'staff1'), dayKey: dayKeyOf(today) }));
    await assertFails(deleteDoc(ref));
  });
  it('misafir araçları okuyamaz', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'vehicles/34ABC123')));
  });
  it('personel araçları okur', async () => {
    await assertSucceeds(getDoc(doc(staff(), 'vehicles/34ABC123')));
  });
  it('personel bugünkü ziyareti yazar ve siler', async () => {
    const ref = doc(staff(), `visits/${today}_34ABC123`);
    await assertSucceeds(setDoc(ref, visitData(today, 'staff1')));
    await assertSucceeds(deleteDoc(ref));
  });
  it('personel başkası adına ziyaret yazamaz', async () => {
    await assertFails(setDoc(doc(staff(), `visits/${today}_34ABC123`), visitData(today, 'admin1')));
  });
  it('personel ziyaret kimliğini veriden farklı yazamaz', async () => {
    await assertFails(setDoc(doc(staff(), `visits/${today}_06A1234`), visitData(today, 'staff1')));
  });
  it('personel dünkü ziyareti yazamaz', async () => {
    await assertFails(setDoc(doc(staff(), `visits/${yesterday}_34ABC123`), visitData(yesterday, 'staff1')));
  });
  it('yetkili dünkü ziyareti yazar', async () => {
    await assertSucceeds(setDoc(doc(admin(), `visits/${yesterday}_34ABC123`), visitData(yesterday, 'admin1')));
  });
  it('personel araç ekleyemez, yetkili ekler', async () => {
    await assertFails(setDoc(doc(staff(), 'vehicles/06A1234'), { plateNorm: '06A1234' }));
    await assertSucceeds(setDoc(doc(admin(), 'vehicles/06A1234'), { plateNorm: '06A1234' }));
  });
  it('personel başkasının kullanıcı belgesini okuyamaz, kendininkini okur', async () => {
    await assertFails(getDoc(doc(staff(), 'users/admin1')));
    await assertSucceeds(getDoc(doc(staff(), 'users/staff1')));
  });
  it('personel kendi rolünü değiştiremez ama jetonunu ekler', async () => {
    await assertFails(updateDoc(doc(staff(), 'users/staff1'), { role: 'admin' }));
    await assertSucceeds(updateDoc(doc(staff(), 'users/staff1'), { fcmTokens: ['t1'] }));
  });
  it('yetkili gün özetini/bildirim zamanını yazamaz, tatili yazar', async () => {
    await assertFails(setDoc(doc(admin(), `days/${today}`), { holiday: true, notifiedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(admin(), `days/${today}`), { holiday: true }));
    await assertFails(setDoc(doc(staff(), `days/${yesterday}`), { holiday: true }));
  });
  it('denetim kaydı: herkes kendi adına ekler, yalnız yetkili okur', async () => {
    await assertSucceeds(addDoc(collection(staff(), 'audit'), { by: 'staff1', at: serverTimestamp(), action: 'visit_add', date: today, plateNorm: '34ABC123' }));
    await assertFails(addDoc(collection(staff(), 'audit'), { by: 'admin1', at: serverTimestamp(), action: 'visit_add', date: today, plateNorm: '34ABC123' }));
    await assertFails(getDoc(doc(staff(), 'audit/x')));
    await assertSucceeds(getDoc(doc(admin(), 'audit/x')));
  });
  it('yıkayan listesini üyeler okur, yalnız yetkili yazar', async () => {
    await assertSucceeds(getDoc(doc(staff(), 'washers/staff2')));
    await assertFails(setDoc(doc(staff(), 'washers/x'), { name: 'X', active: true }));
    await assertSucceeds(setDoc(doc(admin(), 'washers/x'), { name: 'X', active: true }));
  });
  it('personel başka bir yıkayan adına işaretleyemez (herkes kendi telefonunda)', async () => {
    await assertFails(setDoc(doc(staff(), `visits/${today}_34ABC123`), { ...visitData(today, 'staff1'), washedBy: 'staff2', washedByName: 'Personel 2' }));
  });
  it('yıkayan listesine eklenmemiş eski kullanıcı kendi adına işaretleyebilir', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/eski'), { name: 'Eski Personel', role: 'staff', fcmTokens: [] });
    });
    const eski = env.authenticatedContext('eski').firestore();
    await assertSucceeds(setDoc(doc(eski, `visits/${today}_34ABC123`), { ...visitData(today, 'eski'), washedBy: 'eski', washedByName: 'Eski Personel' }));
  });
  it('kayıtlı olmayan yıkayan reddedilir', async () => {
    await assertFails(setDoc(doc(staff(), `visits/${today}_34ABC123`), { ...visitData(today, 'staff1'), washedBy: 'yok', washedByName: 'Yok' }));
  });
  it('yıkayanı yalnız yetkili değiştirir; diğer alanlara dokunamaz', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `visits/${yesterday}_34ABC123`), { date: yesterday, dayKey: dayKeyOf(yesterday), plateNorm: '34ABC123', markedBy: 'staff1', markedAt: serverTimestamp(), washedBy: 'staff1', washedByName: 'Personel' });
    });
    await assertSucceeds(updateDoc(doc(admin(), `visits/${yesterday}_34ABC123`), { washedBy: 'staff2', washedByName: 'Personel 2' }));
    await assertFails(updateDoc(doc(admin(), `visits/${yesterday}_34ABC123`), { washedBy: 'yok', washedByName: 'Yok' }));
    await assertFails(updateDoc(doc(staff(), `visits/${yesterday}_34ABC123`), { washedBy: 'staff1', washedByName: 'Personel' }));
  });
  it('ayarları herkes okur, yalnız yetkili yazar', async () => {
    await assertSucceeds(getDoc(doc(staff(), 'settings/app')));
    await assertFails(setDoc(doc(staff(), 'settings/app'), { notifyTime: '17:00' }));
    await assertSucceeds(setDoc(doc(admin(), 'settings/app'), { notifyTime: '17:00' }));
  });

  it('ilk kurulum: hiç kurulum yokken kişi kendini yönetici yapar; kurulumdan sonra kimse yapamaz', async () => {
    const boss = env.authenticatedContext('boss').firestore();
    await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'meta/setup')));
    const b = writeBatch(boss);
    b.set(doc(boss, 'users/boss'), { name: 'Patron', role: 'admin', fcmTokens: [] });
    b.set(doc(boss, 'meta/setup'), { admin: 'boss', at: serverTimestamp() });
    await assertSucceeds(b.commit());
    const thief = env.authenticatedContext('thief').firestore();
    const t = writeBatch(thief);
    t.set(doc(thief, 'users/thief'), { name: 'X', role: 'admin', fcmTokens: [] });
    t.set(doc(thief, 'meta/setup'), { admin: 'thief', at: serverTimestamp() });
    await assertFails(t.commit());
    await assertFails(setDoc(doc(thief, 'users/thief'), { name: 'X', role: 'admin', fcmTokens: [] }));
  });
  it('ilk kurulumda kendini yönetici yapmak için kurulum belgesi şart; başkası adına olmaz', async () => {
    const boss = env.authenticatedContext('boss').firestore();
    await assertFails(setDoc(doc(boss, 'users/boss'), { name: 'Patron', role: 'admin', fcmTokens: [] }));
    const b = writeBatch(boss);
    b.set(doc(boss, 'users/other'), { name: 'Patron', role: 'admin', fcmTokens: [] });
    b.set(doc(boss, 'meta/setup'), { admin: 'other', at: serverTimestamp() });
    await assertFails(b.commit());
  });
  it('personel yalnız kendi işaretini geri alır; yetkili hepsini', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `visits/${today}_34ABC123`), visitData(today, 'staff2'));
      await setDoc(doc(ctx.firestore(), `visits/${today}_06AB123`), { ...visitData(today, 'staff1'), plateNorm: '06AB123' });
    });
    await assertFails(deleteDoc(doc(staff(), `visits/${today}_34ABC123`)));
    await assertSucceeds(deleteDoc(doc(staff(), `visits/${today}_06AB123`)));
    await assertSucceeds(deleteDoc(doc(admin(), `visits/${today}_34ABC123`)));
  });
  it('yetkili personelin rolünü değiştirir ve erişimini kaldırır', async () => {
    await assertSucceeds(updateDoc(doc(admin(), 'users/staff1'), { role: 'admin' }));
    await assertSucceeds(deleteDoc(doc(admin(), 'users/staff1')));
  });
});
