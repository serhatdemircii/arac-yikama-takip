// Firebase veri katmanı, gerçek kurallarla emülatöre karşı (npm run test:store)
import type { Vehicle } from '@ayt/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { createFirebaseStore } from '../web/src/data/firebaseStore';
import type { AppUser, DataStore } from '../web/src/data/store';
import { istanbulDate } from '../shared/src/schedule';

const PROJECT = 'demo-ayt';
const config = { apiKey: 'demo-key', projectId: PROJECT, authDomain: `${PROJECT}.firebaseapp.com`, appId: 'demo' };
let n = 0;
const make = () => createFirebaseStore(config, { emulators: true, appName: `t${++n}` });

function whenUser(s: DataStore, pred: (u: AppUser | null) => boolean): Promise<AppUser | null> {
  return new Promise((resolve) => { const off = s.onAuth((u) => { if (pred(u)) { queueMicrotask(() => off()); resolve(u); } }); });
}

beforeEach(async () => {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
});

describe('Firebase veri katmanı (kartsız)', () => {
  it('ilk kurulum: yönetici hesabı açılır; ikinci kez kurulum yapılamaz', async () => {
    const s = make();
    expect(await s.hasAdmin!()).toBe(false);
    const admin = whenUser(s, (u) => u?.role === 'admin'); // ekran kurulumdan önce dinlemeye başlar
    await s.createFirstAdmin!({ name: 'Serhat', login: 'patron@ornek.com', password: 'gizli123' });
    expect(await admin).toMatchObject({ name: 'Serhat', role: 'admin' });
    expect(await s.hasAdmin!()).toBe(true);
    const other = make();
    await expect(other.createFirstAdmin!({ name: 'X', login: 'x@ornek.com', password: 'gizli123' })).rejects.toThrow(/zaten/);
  });

  it('yönetici personel hesabı açar (kendi oturumu kapanmaz); personel girer, kendi adına işaretler', async () => {
    const boss = make();
    await boss.createFirstAdmin!({ name: 'Serhat', login: 'patron@ornek.com', password: 'gizli123' });
    const bossUser = (await whenUser(boss, (u) => u?.role === 'admin'))!;
    await boss.createUser({ name: 'Ali Kaya', login: 'ali@ornek.com', password: 'ali1234', role: 'staff' });
    expect(await whenUser(boss, (u) => !!u)).toMatchObject({ name: 'Serhat', role: 'admin' });
    expect((await boss.listUsers()).map((u) => [u.name, u.role]).sort()).toEqual([['Ali Kaya', 'staff'], ['Serhat', 'admin']]);
    const washers = await new Promise<{ name: string }[]>((r) => { const off = boss.watchWashers((w) => { if (w.length === 2) { queueMicrotask(() => off()); r(w); } }); });
    expect(washers.map((w) => w.name).sort()).toEqual(['Ali Kaya', 'Serhat']);
    await expect(boss.createUser({ name: 'Ali 2', login: 'ali@ornek.com', password: 'ali1234', role: 'staff' })).rejects.toThrow('Bu e-posta zaten kayıtlı.');

    const ali = make();
    await ali.signIn('ali@ornek.com', 'ali1234');
    const me = (await whenUser(ali, (u) => !!u))!;
    expect(me.role).toBe('staff');
    const today = istanbulDate(new Date());
    await boss.saveVehicle({ plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'A', ownerPhone: '', note: '', washDays: [0, 1, 2, 3, 4, 5, 6], active: true, createdDate: today, deactivatedDate: null });
    await ali.markArrived(today, '34ABC123', me.uid, { uid: me.uid, name: me.name }, { km: 100, checks: ['Dış yıkama'] });

    // ad düzeltme: yalnız yönetici; yıkamacı listesindeki ad da değişir
    await expect(ali.renameUser!(me.uid, 'Kendim')).rejects.toThrow();
    await boss.renameUser!(me.uid, 'Ali Kayaa');
    const renamed = await new Promise<{ uid: string; name: string }[]>((r) => { const off = boss.watchWashers((w) => { if (w.some((x) => x.name === 'Ali Kayaa')) { queueMicrotask(() => off()); r(w); } }); });
    expect(renamed.find((w) => w.uid === me.uid)?.name).toBe('Ali Kayaa');
    expect((await boss.listUsers()).find((u) => u.uid === me.uid)?.name).toBe('Ali Kayaa');
    // telefon değişikliği: yönetici ister, liste bekleyen numarayı gösterir; personel isteyemez
    await expect(ali.changePhone!(me.uid, '05447778899')).rejects.toThrow();
    await boss.changePhone!(me.uid, '05447778899');
    expect((await boss.listUsers()).find((u) => u.uid === me.uid)?.pendingPhone).toBe('05447778899');
    // şifre değiştirme: mevcut şifre yanlışsa reddedilir; doğruysa yeni şifreyle giriş yapılır
    await expect(ali.changePassword!('yanlis99', 'yeni12345')).rejects.toThrow('Mevcut şifre yanlış.');
    await ali.changePassword!('ali1234', 'yeni12345');
    const ali2 = make();
    await expect(ali2.signIn('ali@ornek.com', 'ali1234')).rejects.toThrow();
    await ali2.signIn('ali@ornek.com', 'yeni12345');
    expect((await whenUser(ali2, (u) => !!u))?.uid).toBe(me.uid);
    // günlük atama: yönetici atar, personel görür ama atayamaz
    await boss.assign!(today, ['34ABC123'], { uid: me.uid, name: me.name });
    const seen = await new Promise<Map<string, { uid: string }>>((r) => { const off = ali.watchAssignments!(today, (m) => { if (m.size) { queueMicrotask(() => off()); r(m); } }); });
    expect(seen.get('34ABC123')?.uid).toBe(me.uid);
    await expect(ali.assign!(today, ['34ABC123'], null)).rejects.toThrow();
    await boss.assign!(today, ['34ABC123'], null);

    // yıkama fotoğrafı: personel yazar, yalnız yönetici açar; geri alınca (fotoğraflı ya da fotoğrafsız) silinir
    const jpg = 'data:image/jpeg;base64,' + 'A'.repeat(2000);
    await ali.unmarkArrived(today, '34ABC123', me.uid);
    await ali.markArrived(today, '34ABC123', me.uid, { uid: me.uid, name: me.name }, { km: 120, checks: [], photo: jpg });
    expect(await boss.loadPhoto!(today, '34ABC123')).toBe(jpg);
    await ali.unmarkArrived(today, '34ABC123', me.uid);
    expect(await boss.loadPhoto!(today, '34ABC123')).toBeNull();

    // plaka düzeltme: araç, yıkama kaydı ve fotoğraf yeni plakaya taşınır; işaretleyen korunur; personel yapamaz
    const yanlis = { plateNorm: '35XYZ100', plate: '35 XYZ 100', ownerName: 'P', ownerPhone: '', note: '', washDays: [] as Vehicle['washDays'], active: true, createdDate: today, deactivatedDate: null };
    await boss.saveVehicle(yanlis);
    await ali.markArrived(today, '35XYZ100', me.uid, { uid: me.uid, name: me.name }, { km: 5, checks: [], photo: jpg });
    await expect(ali.renameVehicle!('35XYZ100', { ...yanlis, plateNorm: '35XYZ101', plate: '35 XYZ 101' })).rejects.toThrow();
    await boss.renameVehicle!('35XYZ100', { ...yanlis, plateNorm: '35XYZ101', plate: '35 XYZ 101' });
    const moved = await new Promise<{ plateNorm: string; markedBy: string }[]>((r) => { const off = boss.watchVisits(today, (vs) => { if (vs.some((x) => x.plateNorm === '35XYZ101')) { queueMicrotask(() => off()); r(vs); } }); });
    expect(moved.find((x) => x.plateNorm === '35XYZ101')?.markedBy).toBe(me.uid);
    expect(moved.some((x) => x.plateNorm === '35XYZ100')).toBe(false);
    expect(await boss.loadPhoto!(today, '35XYZ101')).toBe(jpg);
    expect(await boss.loadPhoto!(today, '35XYZ100')).toBeNull();
    await expect(boss.renameVehicle!('35XYZ101', { ...yanlis, plateNorm: '35XYZ101' })).rejects.toThrow('zaten kayıtlı');
    // aynı araç iki plakayla girildi: birleştirilir, eski kaydın yıkaması ve fotoğrafı hedefe geçer
    await boss.saveVehicle({ ...yanlis, plateNorm: '35XYZ102', plate: '35 XYZ 102', ownerName: '', active: false, deactivatedDate: '2026-01-01' });
    await expect(ali.mergeVehicles!('35XYZ101', '35XYZ102')).rejects.toThrow();
    await boss.mergeVehicles!('35XYZ101', '35XYZ102');
    const merged = await new Promise<{ plateNorm: string; markedBy: string }[]>((r) => { const off = boss.watchVisits(today, (vs) => { if (vs.some((x) => x.plateNorm === '35XYZ102')) { queueMicrotask(() => off()); r(vs); } }); });
    expect(merged.find((x) => x.plateNorm === '35XYZ102')?.markedBy).toBe(me.uid);
    expect(merged.some((x) => x.plateNorm === '35XYZ101')).toBe(false);
    expect(await boss.loadPhoto!(today, '35XYZ102')).toBe(jpg);
    const vsAfter = await new Promise<Vehicle[]>((r) => { const off = boss.watchVehicles((vs) => { queueMicrotask(() => off()); r(vs); }); });
    expect(vsAfter.some((x) => x.plateNorm === '35XYZ101')).toBe(false);
    expect(vsAfter.find((x) => x.plateNorm === '35XYZ102')).toMatchObject({ active: true, ownerName: yanlis.ownerName });
    await boss.deleteVehicles(['35XYZ102']);

    // yıkamacı yanlış plakayı girdi: kendi kaydını (km, fotoğraf) doğru plakaya taşır
    for (const p of ['35XYZ200', '35XYZ201', '35XYZ202']) await boss.saveVehicle({ ...yanlis, plateNorm: p, plate: p });
    await ali.markArrived(today, '35XYZ200', me.uid, { uid: me.uid, name: me.name }, { km: 77, checks: ['Dış yıkama'], photo: jpg });
    await ali.moveVisit!(today, '35XYZ200', '35XYZ201', me.uid);
    const fixed = await new Promise<{ plateNorm: string; km?: number; washedBy?: string }[]>((r) => { const off = ali.watchVisits(today, (vs) => { if (vs.some((x) => x.plateNorm === '35XYZ201')) { queueMicrotask(() => off()); r(vs); } }); });
    expect(fixed.find((x) => x.plateNorm === '35XYZ201')).toMatchObject({ km: 77, washedBy: me.uid });
    expect(fixed.some((x) => x.plateNorm === '35XYZ200')).toBe(false);
    expect(await boss.loadPhoto!(today, '35XYZ201')).toBe(jpg);
    expect(await boss.loadPhoto!(today, '35XYZ200')).toBeNull();
    // bugün zaten yıkanmış plakaya taşınmaz; başkasının kaydını personel taşıyamaz
    await boss.markArrived(today, '35XYZ202', bossUser.uid, undefined, { km: 1, checks: [] });
    await expect(ali.moveVisit!(today, '35XYZ201', '35XYZ202', me.uid)).rejects.toThrow('zaten yıkandı');
    await expect(ali.moveVisit!(today, '35XYZ202', '35XYZ200', me.uid)).rejects.toThrow();
    // yönetici haftanın önceki bir gününe ait kaydı da düzeltir
    const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
    await boss.markArrived(yesterday, '35XYZ200', bossUser.uid, undefined, { km: 5, checks: [], photo: jpg });
    await expect(ali.moveVisit!(yesterday, '35XYZ200', '35XYZ202', me.uid)).rejects.toThrow();
    await boss.moveVisit!(yesterday, '35XYZ200', '35XYZ202', bossUser.uid);
    const past = await boss.loadRange(yesterday, yesterday);
    expect(past.visits.filter((x) => x.plateNorm.startsWith('35XYZ20')).map((x) => [x.plateNorm, x.km])).toEqual([['35XYZ202', 5]]);
    expect(await boss.loadPhoto!(yesterday, '35XYZ202')).toBe(jpg);
    await boss.deleteVehicles(['35XYZ200', '35XYZ201', '35XYZ202']);

    // okuma ekranından kayıtsız araç: personel yeni aracı kendi adıyla ekler, var olanı değiştiremez
    const yeni = { plateNorm: '06AB1234', plate: '06 AB 1234', ownerName: 'M', ownerPhone: '', note: '', washDays: [1] as Vehicle['washDays'],
      active: true, createdDate: today, deactivatedDate: null, addedBy: me.uid, addedByName: me.name, addedNotified: false };
    await ali.saveVehicle(yeni);
    await expect(ali.saveVehicle({ ...yeni, ownerName: 'Değişti' })).rejects.toThrow();
    // serviste: yalnız yönetici işaretler; servisten dönünce alan kalkar, dönem saklanır
    const base = { plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'A', ownerPhone: '', note: '', washDays: [] as Vehicle['washDays'], active: true, createdDate: today, deactivatedDate: null };
    await expect(ali.saveVehicle({ ...base, atServiceSince: today })).rejects.toThrow();
    await boss.saveVehicle({ ...base, atServiceSince: today });
    const { atServiceSince: _s, ...back } = { ...base, atServiceSince: today };
    await boss.saveVehicle({ ...back, atServicePeriods: [] });
    const after = await new Promise<Vehicle>((r) => { const off = boss.watchVehicles((vs) => { const v = vs.find((x) => x.plateNorm === '34ABC123'); if (v && !('atServiceSince' in v)) { queueMicrotask(() => off()); r(v); } }); });
    expect(after.atServicePeriods).toEqual([]);
    // silme: yalnız yönetici (toplu)
    await expect(ali.deleteVehicles(['06AB1234'])).rejects.toThrow();
    await boss.deleteVehicles(['06AB1234', '34ABC123']);
    const left = await new Promise<Vehicle[]>((r) => { const off = boss.watchVehicles((vs) => { if (!vs.some((v) => v.plateNorm === '06AB1234')) { queueMicrotask(() => off()); r(vs); } }); });
    expect(left.map((v) => v.plateNorm)).not.toContain('34ABC123');
  });

  it('yönetici rol değiştirir ve erişimi kaldırır', async () => {
    const boss = make();
    await boss.createFirstAdmin!({ name: 'Serhat', login: 'patron@ornek.com', password: 'gizli123' });
    await whenUser(boss, (u) => u?.role === 'admin');
    await boss.createUser({ name: 'Ali', login: 'ali@ornek.com', password: 'ali1234', role: 'staff' });
    const ali = make();
    await ali.signIn('ali@ornek.com', 'ali1234');
    const me = (await whenUser(ali, (u) => !!u))!;
    await boss.setRole(me.uid, 'admin');
    await whenUser(ali, (u) => u?.role === 'admin');
    await boss.removeAccess!(me.uid);
    expect(await whenUser(ali, (u) => u === null)).toBeNull();
  });

  it('yarım kalmış kurulum aynı e-posta ve şifreyle tamamlanır', async () => {
    const s = make();
    await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'patron@ornek.com', password: 'gizli123' }),
    });
    await s.createFirstAdmin!({ name: 'Serhat', login: 'patron@ornek.com', password: 'gizli123' });
    expect(await whenUser(s, (u) => u?.role === 'admin')).toMatchObject({ role: 'admin' });
  });

  it('üyelik belgesi sonradan yazılsa da ekran kullanıcıyı görür (dinleyici kapanmaz)', async () => {
    await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'patron@ornek.com', password: 'gizli123' }),
    });
    const s = make();
    const admin = whenUser(s, (u) => u?.role === 'admin');
    await s.signIn('patron@ornek.com', 'gizli123'); // henüz üye değil: belge yok
    await new Promise((r) => setTimeout(r, 800));
    await s.createFirstAdmin!({ name: 'Serhat', login: 'patron@ornek.com', password: 'gizli123' });
    expect(await Promise.race([admin, new Promise((r) => setTimeout(() => r('zaman aşımı'), 5000))])).toMatchObject({ role: 'admin' });
  });

  it('kurulum biter bitmez açılan ekran listeleri kuralca reddedilmez (kullanıcı sunucu onayından sonra gelir)', async () => {
    const s = make();
    const setup = s.createFirstAdmin!({ name: 'Serhat', login: 'patron@ornek.com', password: 'gizli123' });
    await whenUser(s, (u) => u?.role === 'admin'); // ekran bu anda Bugün listelerini açar
    const got = await Promise.race([
      new Promise((r) => { const off = s.watchVehicles(() => { queueMicrotask(() => off()); r('liste geldi'); }); }),
      new Promise((r) => setTimeout(() => r('liste gelmedi'), 5000)),
    ]);
    await setup;
    expect(got).toBe('liste geldi');
  });

  it('telefon numarasıyla: yönetici kurulur, personel açılır, personel numarasını farklı yazsa da girer', async () => {
    const boss = make();
    await boss.createFirstAdmin!({ name: 'Serhat', login: '0532 000 00 01', password: 'gizli123' });
    await whenUser(boss, (u) => u?.role === 'admin');
    await boss.createUser({ name: 'Ali Kaya', login: '0533 111 22 33', password: 'ali1234', role: 'staff' });
    const users = await boss.listUsers();
    expect(users.find((u) => u.name === 'Ali Kaya')).toMatchObject({ phone: '05331112233' });
    expect(users.find((u) => u.name === 'Serhat')).toMatchObject({ phone: '05320000001' });
    await expect(boss.createUser({ name: 'Ali 2', login: '+90 533 111 22 33', password: 'ali1234', role: 'staff' })).rejects.toThrow('Bu numara zaten kayıtlı.');
    await expect(boss.createUser({ name: 'X', login: '0212 111 22 33', password: 'ali1234', role: 'staff' })).rejects.toThrow('Telefon numarası geçersiz.');
    const ali = make();
    await ali.signIn('5331112233', 'ali1234');
    expect(await whenUser(ali, (u) => !!u)).toMatchObject({ name: 'Ali Kaya', role: 'staff' });
    const yanlis = make();
    await expect(yanlis.signIn('0533 111 22 33', 'yanlis1')).rejects.toThrow('Telefon numarası veya şifre hatalı.');
  });

  it('kurum logosu: yönetici yükler, giriş yapmamış ekran görür, kaldırınca kaybolur', async () => {
    const boss = make();
    await boss.createFirstAdmin!({ name: 'Serhat', login: '0532 000 00 01', password: 'gizli123' });
    await whenUser(boss, (u) => u?.role === 'admin');
    const guest = make();
    const seen = (want: (d: string | null) => boolean) => new Promise<string | null>((r) => { const off = guest.watchLogo!((d) => { if (want(d)) { queueMicrotask(() => off()); r(d); } }); });
    const DATA = 'data:image/png;base64,QUJD';
    const got = seen((d) => d === DATA);
    await boss.saveLogo!(DATA);
    expect(await got).toBe(DATA);
    const gone = seen((d) => d === null);
    await boss.saveLogo!(null);
    expect(await gone).toBeNull();
  });
});
