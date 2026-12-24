import { deleteApp, initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth, indexedDBLocalPersistence, initializeAuth, inMemoryPersistence,
  EmailAuthProvider, onAuthStateChanged, reauthenticateWithCredential, signInWithEmailAndPassword, signOut, updatePassword, type Auth,
} from 'firebase/auth';
import {
  arrayRemove, arrayUnion, collection, connectFirestoreEmulator, deleteDoc, deleteField, doc, getDoc, getDocs, getFirestore, initializeFirestore, onSnapshot,
  persistentLocalCache, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch, type Firestore,
} from 'firebase/firestore';
import { dayKeyOf, DEFAULT_CHECKLIST, DEFAULT_NOTIFY_TIME, istanbulDate, loginEmail, mergeInto, normalizePhone, reactivate } from '@ayt/shared';
import type { DayInfo, Role, Vehicle, Visit } from '@ayt/shared';
import type { DataStore, Settings, WashDetails, WasherRef } from './store';
import { enableFcmPush, rememberToken, savedToken } from '../lib/push';

const toVisit = (d: Record<string, unknown>): Visit => ({
  ...(typeof d.washedBy === 'string' ? { washedBy: d.washedBy, washedByName: String(d.washedByName ?? '') } : {}),
  ...(typeof d.km === 'number' ? { km: d.km } : {}),
  ...(d.hasPhoto === true ? { hasPhoto: true } : {}),
  ...(Array.isArray(d.checks) ? { checks: d.checks.map(String) } : {}),
  date: d.date as string, dayKey: d.dayKey as number, plateNorm: d.plateNorm as string, markedBy: d.markedBy as string,
  markedAt: d.markedAt instanceof Timestamp ? d.markedAt.toDate() : new Date(),
});

function chunks<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}

/** Firebase hata kodunu Türkçe iletiye çevirir */
function authMessage(e: unknown, fallback: string, phone = false): string {
  const code = (e as { code?: string }).code ?? '';
  if (code.includes('email-already-in-use')) return phone ? 'Bu numara zaten kayıtlı.' : 'Bu e-posta zaten kayıtlı.';
  if (code.includes('weak-password')) return 'Şifre en az 6 karakter olmalı.';
  if (code.includes('invalid-email')) return 'E-posta geçersiz.';
  if (code.includes('network')) return 'İnternet bağlantısı yok.';
  return fallback;
}

/** Girişte yazılanı (cep numarası ya da e-posta) Firebase kimliğine çevirir */
function resolveLogin(login: string): { email: string; phone?: string } {
  const email = loginEmail(login);
  if (!email) throw new Error(login.includes('@') ? 'E-posta geçersiz.' : 'Telefon numarası geçersiz.');
  const phone = login.includes('@') ? undefined : normalizePhone(login)!;
  return phone ? { email, phone } : { email };
}

export interface FirebaseStoreOptions {
  emulators?: boolean;
  vapidKey?: string;
  /** Telefon uygulaması: oturum kalıcı + çevrimdışı önbellek */
  native?: boolean;
  /** Aynı işlemde birden çok örnek (testler) */
  appName?: string;
}

export function createFirebaseStore(config: FirebaseOptions, opts: FirebaseStoreOptions = {}): DataStore {
  const app = initializeApp(config, opts.appName);
  const auth: Auth = opts.native ? initializeAuth(app, { persistence: indexedDBLocalPersistence }) : getAuth(app);
  const db: Firestore = opts.native ? initializeFirestore(app, { localCache: persistentLocalCache() }) : getFirestore(app);
  if (opts.emulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }

  /** Yöneticinin oturumunu bozmadan yeni hesap açar (ikinci, bellekte bir Firebase örneği) */
  async function createAccount(email: string, password: string, phone: boolean): Promise<string> {
    const tmp = initializeApp(config, `hesap-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    try {
      const tmpAuth = initializeAuth(tmp, { persistence: inMemoryPersistence });
      if (opts.emulators) connectAuthEmulator(tmpAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
      const cred = await createUserWithEmailAndPassword(tmpAuth, email, password);
      await signOut(tmpAuth);
      return cred.user.uid;
    } catch (e) {
      throw new Error(authMessage(e, 'Kullanıcı oluşturulamadı.', phone));
    } finally {
      await deleteApp(tmp).catch(() => {});
    }
  }

  async function writeVisit(date: string, plateNorm: string, uid: string, add: boolean, washer?: WasherRef, details?: WashDetails) {
    const b = writeBatch(db);
    const ref = doc(db, 'visits', `${date}_${plateNorm}`);
    const w = washer ? { washedBy: washer.uid, washedByName: washer.name } : {};
    const d = details ? { km: details.km, checks: details.checks, ...(details.photo ? { hasPhoto: true } : {}) } : {};
    const photoRef = doc(db, 'fotolar', `${date}_${plateNorm}`);
    if (add) {
      b.set(ref, { date, dayKey: dayKeyOf(date), plateNorm, markedBy: uid, markedAt: serverTimestamp(), ...w, ...d });
      if (details?.photo) b.set(photoRef, { data: details.photo, date, dayKey: dayKeyOf(date), plateNorm, by: uid, at: serverTimestamp() });
    } else {
      b.delete(ref);
      b.delete(photoRef);
    }
    b.set(doc(collection(db, 'audit')), { at: serverTimestamp(), by: uid, action: add ? 'visit_add' : 'visit_remove', date, plateNorm });
    await b.commit();
  }

  return {
    kind: 'firebase',
    now: () => new Date(),

    onAuth(cb) {
      let unsubUser: (() => void) | null = null;
      const unsubAuth = onAuthStateChanged(auth, (u) => {
        unsubUser?.();
        unsubUser = null;
        if (!u) return cb(null);
        // Yalnız sunucunun onayladığı hâli kullanılır: kurulumda kendi yazdığımız belge
        // henüz sunucuya ulaşmadan ekran açılırsa listeler kuralca reddedilip kapanırdı.
        unsubUser = onSnapshot(doc(db, 'users', u.uid), { includeMetadataChanges: true }, (s) => {
          if (s.metadata.hasPendingWrites) return;
          const d = s.data();
          cb(d ? { uid: u.uid, name: d.name, role: d.role, email: u.email ?? undefined, ...(d.phone ? { phone: d.phone } : {}) } : null);
        }, () => cb(null));
      });
      return () => { unsubUser?.(); unsubAuth(); };
    },
    async signIn(login, password) {
      const id = loginEmail(login);
      if (!id) throw new Error('Telefon numarası geçersiz.');
      try { await signInWithEmailAndPassword(auth, id, password); }
      catch { throw new Error(login.includes('@') ? 'E-posta veya şifre hatalı.' : 'Telefon numarası veya şifre hatalı.'); }
    },
    async changePassword(current, next) {
      const u = auth.currentUser;
      if (!u?.email) throw new Error('Oturum bulunamadı. Çıkış yapıp yeniden girin.');
      try {
        await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, current));
      } catch (e) {
        const code = (e as { code?: string }).code ?? '';
        if (code === 'auth/too-many-requests') throw new Error('Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.');
        if (code === 'auth/network-request-failed') throw new Error('İnternet bağlantısı yok.');
        throw new Error('Mevcut şifre yanlış.');
      }
      try { await updatePassword(u, next); }
      catch (e) {
        if ((e as { code?: string }).code === 'auth/weak-password') throw new Error('Yeni şifre çok zayıf; en az 6 karakter olmalı.');
        throw new Error('Şifre değiştirilemedi. Tekrar deneyin.');
      }
    },
    async signOut() {
      // bu cihazın jetonu çıkış yapan kullanıcıdan kaldırılır; sonra giren kişi onun bildirimlerini almaz
      const token = savedToken();
      const uid = auth.currentUser?.uid;
      if (token && uid) await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayRemove(token) }).catch(() => {});
      rememberToken(null);
      await signOut(auth);
    },

    watchVehicles: (cb) => onSnapshot(collection(db, 'vehicles'), (s) => cb(s.docs.map((d) => d.data() as Vehicle))),
    // Son km'ler: zamanlanmış iş yıkamalardan bakim/{plaka} belgelerine yazar (≤ 30 dk gecikmeli)
    watchAssignments: (date, cb) => onSnapshot(doc(db, 'atama', date), (s) => {
      const m = new Map<string, WasherRef>();
      for (const [p, w] of Object.entries(s.data() ?? {})) {
        if (w && typeof w.uid === 'string') m.set(p, { uid: w.uid, name: String(w.name ?? '') });
      }
      cb(m);
    }),
    assign: (date, plates, washer) => setDoc(doc(db, 'atama', date),
      Object.fromEntries(plates.map((p) => [p, washer ? { uid: washer.uid, name: washer.name } : deleteField()])), { merge: true }),
    async loadPhoto(date, plateNorm) {
      const s = await getDoc(doc(db, 'fotolar', `${date}_${plateNorm}`));
      return s.exists() ? (s.data().data as string) : null;
    },
    watchLastKms: (cb) => onSnapshot(collection(db, 'bakim'), (s) => cb(new Map(
      s.docs.filter((d) => typeof d.data().km === 'number').map((d) => [d.id, d.data().km as number])))),
    async renameVehicle(old, v) {
      if ((await getDoc(doc(db, 'vehicles', v.plateNorm))).exists()) throw new Error('Bu plaka zaten kayıtlı');
      const [visits, photos] = await Promise.all([
        getDocs(query(collection(db, 'visits'), where('plateNorm', '==', old))),
        getDocs(query(collection(db, 'fotolar'), where('plateNorm', '==', old))),
      ]);
      // önce geçmiş kayıtlar yeni plakaya kopyalanır, araç en son taşınır (yarıda kalırsa eski araç yerinde kalır)
      const moves = [
        ...visits.docs.map((d) => ({ col: 'visits', old: d.id, data: { ...d.data(), plateNorm: v.plateNorm } as Record<string, unknown> })),
        ...photos.docs.map((d) => ({ col: 'fotolar', old: d.id, data: { ...d.data(), plateNorm: v.plateNorm } as Record<string, unknown> })),
      ];
      for (let i = 0; i < moves.length; i += 200) {
        const b = writeBatch(db);
        for (const m of moves.slice(i, i + 200)) {
          b.set(doc(db, m.col, `${m.data.date as string}_${v.plateNorm}`), m.data);
          b.delete(doc(db, m.col, m.old));
        }
        await b.commit();
      }
      const b = writeBatch(db);
      b.set(doc(db, 'vehicles', v.plateNorm), v);
      b.delete(doc(db, 'vehicles', old));
      await b.commit();
    },
    async mergeVehicles(old, target) {
      const [oldV, targetV] = await Promise.all([getDoc(doc(db, 'vehicles', old)), getDoc(doc(db, 'vehicles', target))]);
      if (!oldV.exists() || !targetV.exists()) throw new Error('Araç bulunamadı.');
      const [visits, photos, tVisits, tPhotos] = await Promise.all([old, old, target, target].map((p, i) =>
        getDocs(query(collection(db, i % 2 ? 'fotolar' : 'visits'), where('plateNorm', '==', p)))));
      const taken = new Set([...tVisits.docs, ...tPhotos.docs].map((d) => d.ref.path));
      // hedefte o günün kaydı yoksa taşınır; varsa hedefteki kalır
      const moves = [...visits.docs.map((d) => ['visits', d] as const), ...photos.docs.map((d) => ['fotolar', d] as const)];
      for (let i = 0; i < moves.length; i += 200) {
        const b = writeBatch(db);
        for (const [col, d] of moves.slice(i, i + 200)) {
          const to = doc(db, col, `${d.data().date as string}_${target}`);
          if (!taken.has(to.path)) b.set(to, { ...d.data(), plateNorm: target });
          b.delete(d.ref);
        }
        await b.commit();
      }
      const b = writeBatch(db);
      b.set(doc(db, 'vehicles', target), mergeInto(oldV.data() as Vehicle, targetV.data() as Vehicle, istanbulDate(new Date())));
      b.delete(doc(db, 'vehicles', old));
      await b.commit();
    },
    async deleteVehicles(plates) {
      for (let i = 0; i < plates.length; i += 400) {
        const b = writeBatch(db);
        for (const p of plates.slice(i, i + 400)) b.delete(doc(db, 'vehicles', p));
        await b.commit();
      }
    },
    saveVehicle: (v) => setDoc(doc(db, 'vehicles', v.plateNorm), v),
    deactivateVehicle: (p, today) => updateDoc(doc(db, 'vehicles', p), { active: false, deactivatedDate: today }),
    async reactivateVehicle(p, today) {
      const ref = doc(db, 'vehicles', p);
      const v = (await getDoc(ref)).data() as Vehicle | undefined;
      if (v) await setDoc(ref, reactivate(v, today));
    },
    async importVehicles(vs) {
      for (const part of chunks(vs, 400)) {
        const b = writeBatch(db);
        part.forEach((v) => b.set(doc(db, 'vehicles', v.plateNorm), v));
        await b.commit();
      }
    },

    watchVisits: (date, cb) => onSnapshot(query(collection(db, 'visits'), where('date', '==', date)),
      (s) => cb(s.docs.map((d) => toVisit(d.data())))),
    watchDay: (date, cb) => onSnapshot(doc(db, 'days', date), (s) => cb({ date, holiday: s.data()?.holiday === true })),
    markArrived: (date, p, uid, washer, details) => writeVisit(date, p, uid, true, washer, details),
    async setWasher(date, p, washer, uid) {
      const b = writeBatch(db);
      b.update(doc(db, 'visits', `${date}_${p}`), { washedBy: washer.uid, washedByName: washer.name });
      b.set(doc(collection(db, 'audit')), { at: serverTimestamp(), by: uid, action: 'washer_change', date, plateNorm: p, washedBy: washer.uid });
      await b.commit();
    },
    watchWashers: (cb) => onSnapshot(collection(db, 'washers'),
      (s) => cb(s.docs.map((d) => ({ uid: d.id, name: d.data().name as string, active: d.data().active !== false })))),
    unmarkArrived: (date, p, uid) => writeVisit(date, p, uid, false),
    async moveVisit(date, from, to, uid) {
      const oldRef = doc(db, 'visits', `${date}_${from}`);
      const newRef = doc(db, 'visits', `${date}_${to}`);
      const [o, n] = await Promise.all([getDoc(oldRef), getDoc(newRef)]);
      if (!o.exists()) throw new Error('Kayıt bulunamadı.');
      if (n.exists()) throw new Error('Bu araç bugün zaten yıkandı olarak işaretli.');
      const d = o.data();
      const oldPhoto = doc(db, 'fotolar', `${date}_${from}`);
      const photo = d.hasPhoto ? await getDoc(oldPhoto) : null;
      const b = writeBatch(db);
      b.set(newRef, {
        date, dayKey: dayKeyOf(date), plateNorm: to, markedBy: uid, markedAt: serverTimestamp(),
        ...(d.washedBy ? { washedBy: d.washedBy, washedByName: d.washedByName ?? '' } : {}),
        ...(typeof d.km === 'number' ? { km: d.km } : {}), ...(Array.isArray(d.checks) ? { checks: d.checks } : {}),
        ...(photo?.exists() ? { hasPhoto: true } : {}),
      });
      if (photo?.exists()) {
        b.set(doc(db, 'fotolar', `${date}_${to}`), { data: photo.data().data, date, dayKey: dayKeyOf(date), plateNorm: to, by: uid, at: serverTimestamp() });
      }
      b.delete(oldRef);
      b.delete(oldPhoto);
      b.set(doc(collection(db, 'audit')), { at: serverTimestamp(), by: uid, action: 'visit_move', date, plateNorm: to, from });
      await b.commit();
    },
    async loadRange(from, to) {
      const [vs, ds] = await Promise.all([
        getDocs(query(collection(db, 'visits'), where('date', '>=', from), where('date', '<=', to))),
        getDocs(query(collection(db, 'days'), where('holiday', '==', true))),
      ]);
      const days: DayInfo[] = ds.docs.map((d) => ({ date: d.id, holiday: true })).filter((d) => d.date >= from && d.date <= to);
      return { visits: vs.docs.map((d) => toVisit(d.data())), days };
    },

    watchSettings: (cb) => onSnapshot(doc(db, 'settings', 'app'),
      (s) => cb({
        notifyTime: (s.data()?.notifyTime as string) ?? DEFAULT_NOTIFY_TIME,
        checklist: Array.isArray(s.data()?.checklist) ? (s.data()!.checklist as string[]) : [...DEFAULT_CHECKLIST],
        ...(typeof s.data()?.serviceIntervalKm === 'number' ? { serviceIntervalKm: s.data()!.serviceIntervalKm as number } : {}),
        ...(typeof s.data()?.photoRetentionDays === 'number' ? { photoRetentionDays: s.data()!.photoRetentionDays as number } : {}),
        ...(typeof s.data()?.serviceWarnKm === 'number' ? { serviceWarnKm: s.data()!.serviceWarnKm as number } : {}),
      })),
    saveSettings: (s: Partial<Settings>) => setDoc(doc(db, 'settings', 'app'), s, { merge: true }),
    async setHoliday(date, holiday) {
      const ref = doc(db, 'days', date);
      const exists = (await getDoc(ref)).exists();
      if (exists) await updateDoc(ref, { holiday });
      else await setDoc(ref, { holiday });
    },
    async listHolidays() {
      const s = await getDocs(query(collection(db, 'days'), where('holiday', '==', true)));
      return s.docs.map((d) => d.id).sort();
    },

    async listUsers() {
      const [s, pending] = await Promise.all([getDocs(collection(db, 'users')), getDocs(collection(db, 'telDegisim')).catch(() => null)]);
      const req = new Map((pending?.docs ?? []).map((d) => [d.id, d.data()]));
      return s.docs.map((d) => {
        const r = req.get(d.id);
        return {
          uid: d.id, name: d.data().name, role: d.data().role as Role,
          ...(d.data().phone ? { phone: d.data().phone as string } : {}),
          ...(r ? { pendingPhone: r.phone as string, ...(r.error ? { phoneError: r.error as string } : {}) } : {}),
        };
      });
    },
    async changePhone(uid, phone) {
      await setDoc(doc(db, 'telDegisim', uid), { phone, by: auth.currentUser!.uid, at: serverTimestamp() });
    },
    async createUser(input) {
      const name = input.name.trim();
      if (!name) throw new Error('Ad gerekli.');
      const { email, phone } = resolveLogin(input.login);
      const uid = await createAccount(email, input.password, !!phone);
      const b = writeBatch(db);
      b.set(doc(db, 'users', uid), { name, role: input.role, fcmTokens: [], ...(phone ? { phone } : {}) });
      b.set(doc(db, 'washers', uid), { name, active: true });
      await b.commit();
    },
    async renameUser(uid, name) {
      const b = writeBatch(db);
      b.update(doc(db, 'users', uid), { name });
      b.set(doc(db, 'washers', uid), { name }, { merge: true });
      await b.commit();
    },
    async setRole(uid, role) { await updateDoc(doc(db, 'users', uid), { role }); },
    watchLogo(cb) {
      return onSnapshot(doc(db, 'meta', 'logo'), (s) => {
        const d = s.data()?.data;
        cb(typeof d === 'string' && d.startsWith('data:image/') ? d : null);
      }, () => cb(null));
    },
    async saveLogo(dataUrl) {
      if (dataUrl) await setDoc(doc(db, 'meta', 'logo'), { data: dataUrl, at: serverTimestamp() });
      else await deleteDoc(doc(db, 'meta', 'logo'));
    },
    async appVersion() { return (await getDoc(doc(db, 'meta', 'surum'))).data() ?? null; },
    async hasAdmin() { return (await getDoc(doc(db, 'meta', 'setup'))).exists(); },
    async createFirstAdmin({ name, login, password }) {
      if (!name.trim()) throw new Error('Ad gerekli.');
      if ((await getDoc(doc(db, 'meta', 'setup'))).exists()) throw new Error('Kurulum zaten yapılmış. Yöneticinin açtığı hesapla giriş yapın.');
      let uid: string;
      const { email, phone } = resolveLogin(login);
      try { uid = (await createUserWithEmailAndPassword(auth, email, password)).user.uid; }
      catch (e) {
        // önceki denemede hesap açılıp kurulum yarım kaldıysa aynı şifreyle devam edilir
        if (!String((e as { code?: string }).code).includes('email-already-in-use')) throw new Error(authMessage(e, 'Hesap oluşturulamadı.', !!phone));
        try { uid = (await signInWithEmailAndPassword(auth, email, password)).user.uid; }
        catch { throw new Error(phone ? 'Bu numara zaten kayıtlı ve şifre uyuşmuyor.' : 'Bu e-posta zaten kayıtlı ve şifre uyuşmuyor.'); }
      }
      try {
        const b = writeBatch(db);
        b.set(doc(db, 'users', uid), { name: name.trim(), role: 'admin', fcmTokens: [], ...(phone ? { phone } : {}) });
        b.set(doc(db, 'meta', 'setup'), { admin: uid, at: serverTimestamp() });
        await b.commit();
      } catch {
        await signOut(auth);
        throw new Error('Kurulum zaten yapılmış. Yöneticinin açtığı hesapla giriş yapın.');
      }
      await setDoc(doc(db, 'washers', uid), { name: name.trim(), active: true });
    },
    async removeAccess(uid) {
      if (uid === auth.currentUser?.uid) throw new Error('Kendi erişiminizi kaldıramazsınız.');
      await deleteDoc(doc(db, 'users', uid));
      await updateDoc(doc(db, 'washers', uid), { active: false }).catch(() => {});
    },

    async readPlate(image) {
      const { ocrInBrowser } = await import('../lib/tesseract');
      return ocrInBrowser(image);
    },

    async addPushToken(uid, token) { await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(token) }); },
    async enablePush(uid) {
      const token = await enableFcmPush(app, opts.vapidKey);
      await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(token) });
    },
    async refreshPush(uid) {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const old = savedToken();
      const token = await enableFcmPush(app, opts.vapidKey, false);
      if (token !== old || !old) {
        await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(token) });
        if (old && old !== token) await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayRemove(old) });
      }
    },
  };
}
