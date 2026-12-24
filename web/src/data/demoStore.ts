import {
  addDays, dayKeyOf, DEFAULT_CHECKLIST, formatPlate, istanbulDate, mergeInto, notificationBody, NOTIFY_TITLE, reactivate, summarizeDay, weekdayOf, weekStart,
} from '@ayt/shared';
import type { DayInfo, Role, Vehicle, Visit, Weekday } from '@ayt/shared';
import { normalizePhone } from '@ayt/shared';
import type { AppUser, DataStore, Settings, Unsub, WasherRef } from './store';
import { lastKmOf, latestKms } from './localStore';

const STAFF: AppUser[] = [
  { uid: 'demo-staff', name: 'Demo Personel', role: 'staff', email: 'personel' },
  { uid: 'st-mehmet', name: 'Mehmet Usta', role: 'staff', email: 'mehmet' },
  { uid: 'st-ali', name: 'Ali Kaya', role: 'staff', email: 'ali' },
  { uid: 'st-hasan', name: 'Hasan Demir', role: 'staff', email: 'hasan' },
  { uid: 'st-emre', name: 'Emre Şahin', role: 'staff', email: 'emre' },
  { uid: 'st-burak', name: 'Burak Yıldız', role: 'staff', email: 'burak' },
];

const KEY = 'ayt-demo-v2';

interface DemoState {
  vehicles: Vehicle[];
  visits: { date: string; plateNorm: string; markedAt: string; markedBy: string; washedBy?: string; washedByName?: string; km?: number; checks?: string[]; hasPhoto?: boolean }[];
  holidays: string[];
  settings: Settings;
  logo?: string | null;
  users: AppUser[];
  currentUid: string | null;
}

const FIRST = ['Ahmet', 'Mehmet', 'Ayşe', 'Fatma', 'Mustafa', 'Emine', 'Ali', 'Zeynep', 'Hüseyin', 'Elif',
  'Hasan', 'Merve', 'İbrahim', 'Esra', 'Murat', 'Selin', 'Emre', 'Derya', 'Burak', 'Gül'];
const LAST = ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Öztürk', 'Aydın', 'Arslan', 'Doğan'];
const PROVINCES = ['34', '06', '35', '16', '07', '41', '01', '42'];
const LETTERS = 'ABCDEFGHJKLMNPRSTUVYZ';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seed(now: Date): DemoState {
  const r = rng(20261219);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const today = istanbulDate(now);
  const mainDay = weekdayOf(today);
  const created = addDays(today, -63);
  const owners = Array.from({ length: 70 }, () => ({
    name: `${pick(FIRST)} ${pick(LAST)}`,
    phone: `05${30 + Math.floor(r() * 20)}${String(Math.floor(r() * 1e7)).padStart(7, '0')}`,
  }));
  const vehicles: Vehicle[] = [];
  const used = new Set<string>();
  while (vehicles.length < 100) {
    const letters = Array.from({ length: 1 + Math.floor(r() * 3) }, () => pick([...LETTERS])).join('');
    const digits = String(Math.floor(r() * (letters.length === 3 ? 1000 : 10000))).padStart(letters.length === 3 ? 3 : 4, '0');
    const plateNorm = `${pick(PROVINCES)}${letters}${digits}`;
    if (used.has(plateNorm)) continue;
    used.add(plateNorm);
    const owner = owners[vehicles.length % owners.length];
    const washDays: Weekday[] = [mainDay];
    if (r() < 0.2) washDays.push(((mainDay + 3) % 7) as Weekday);
    vehicles.push({
      plateNorm, plate: formatPlate(plateNorm), ownerName: owner.name, ownerPhone: owner.phone,
      washDays: washDays.sort(), note: '', active: true, createdDate: created, deactivatedDate: null,
    });
  }
  // her aracın bir "düzen" olasılığı: çoğu düzenli, bazıları sık aksatır
  const reliability = new Map(vehicles.map((v) => [v.plateNorm, r() < 0.15 ? 0.35 : 0.85 + r() * 0.15]));
  const visits: DemoState['visits'] = [];
  // araçlar haftada bir kez, haftanın rastgele bir gününde yıkanır; bu haftanın önceki günleri boş (bugün aşağıda)
  const thisWeek = weekStart(today);
  for (let wk = weekStart(created); wk < thisWeek; wk = addDays(wk, 7)) {
    for (const v of vehicles) {
      const d = addDays(wk, Math.floor(r() * 6));
      if (d < created) continue;
      if (r() < reliability.get(v.plateNorm)!) {
        const w = STAFF[Math.floor(r() * r() * STAFF.length)]; // bazı personel daha çok yıkar
        const hh = String(8 + Math.floor(r() * 9)).padStart(2, '0');
        const mm = String(Math.floor(r() * 60)).padStart(2, '0');
        visits.push({ date: d, plateNorm: v.plateNorm, markedAt: `${d}T${hh}:${mm}:00+03:00`, markedBy: w.uid, washedBy: w.uid, washedByName: w.name });
      }
    }
  }
  // bugün: ilk 70 araç gelmiş
  vehicles.slice(0, 70).forEach((v, i) => {
    const w = STAFF[i % STAFF.length];
    visits.push({ date: today, plateNorm: v.plateNorm, markedAt: now.toISOString(), markedBy: w.uid, washedBy: w.uid, washedByName: w.name });
  });
  return {
    vehicles, visits, holidays: [], settings: { notifyTime: '18:00', checklist: [...DEFAULT_CHECKLIST] }, currentUid: null,
    users: [
      { uid: 'demo-admin', name: 'Demo Yetkili', role: 'admin', email: 'yetkili' },
      ...STAFF,
    ],
  };
}

export function createDemoStore(
  clock: () => Date = () => new Date(),
  opts: { ocr?: (image: Blob) => Promise<string> } = {},
): DataStore & { reset(): void } {
  let state: DemoState;
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? (JSON.parse(raw) as DemoState) : seed(clock());
    state.settings = { ...{ notifyTime: '18:00', checklist: [...DEFAULT_CHECKLIST] } as Settings, ...state.settings };
  } catch {
    state = seed(clock());
  }
  const listeners = new Set<() => void>();
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* depolama yoksa yalnız bellekte tutulur */ }
    listeners.forEach((l) => l());
  };
  const watch = <T,>(get: () => T, cb: (v: T) => void): Unsub => {
    const l = () => cb(get());
    listeners.add(l);
    l();
    return () => { listeners.delete(l); };
  };
  const photos = new Map<string, string>();
  const assignments = new Map<string, Map<string, WasherRef>>(); // demo: yalnız bellekte
  const me = () => state.users.find((u) => u.uid === state.currentUid) ?? null;
  const toVisit = (v: DemoState['visits'][number]): Visit => ({
    date: v.date, dayKey: dayKeyOf(v.date), plateNorm: v.plateNorm, markedAt: new Date(v.markedAt), markedBy: v.markedBy,
    ...(v.washedBy ? { washedBy: v.washedBy, washedByName: v.washedByName } : {}),
    ...(v.km !== undefined ? { km: v.km } : {}), ...(v.checks ? { checks: [...v.checks] } : {}),
    ...(v.hasPhoto ? { hasPhoto: true } : {}),
  });
  const dayInfo = (date: string): DayInfo => ({ date, holiday: state.holidays.includes(date) });

  return {
    kind: 'demo',
    now: clock,
    reset() { try { localStorage.removeItem(KEY); } catch { /* yok say */ } state = seed(clock()); save(); },

    onAuth: (cb) => watch(me, cb),
    async signIn(email) {
      const key = email.trim().toLocaleLowerCase('tr-TR');
      const u = state.users.find((x) => x.email?.toLocaleLowerCase('tr-TR') === key);
      if (!u) throw new Error('E-posta veya şifre hatalı.');
      state.currentUid = u.uid; save();
    },
    async signOut() { state.currentUid = null; save(); },
    async changePassword() { /* demoda şifre yok */ },

    watchVehicles: (cb) => watch(() => [...state.vehicles], cb),
    async saveVehicle(v) {
      state.vehicles = [...state.vehicles.filter((x) => x.plateNorm !== v.plateNorm), v]; save();
    },
    async renameVehicle(old, v) {
      if (state.vehicles.some((x) => x.plateNorm === v.plateNorm)) throw new Error('Bu plaka zaten kayıtlı');
      state.vehicles = [...state.vehicles.filter((x) => x.plateNorm !== old), v];
      state.visits = state.visits.map((x) => x.plateNorm === old ? { ...x, plateNorm: v.plateNorm } : x);
      for (const [k, d] of [...photos]) if (k.endsWith(`_${old}`)) { photos.delete(k); photos.set(`${k.slice(0, 10)}_${v.plateNorm}`, d); }
      for (const m of assignments.values()) { const w = m.get(old); if (w) { m.delete(old); m.set(v.plateNorm, w); } }
      save();
    },
    async mergeVehicles(old, target) {
      const o = state.vehicles.find((x) => x.plateNorm === old); const t = state.vehicles.find((x) => x.plateNorm === target);
      if (!o || !t) throw new Error('Araç bulunamadı.');
      const has = new Set(state.visits.filter((x) => x.plateNorm === target).map((x) => x.date));
      state.visits = state.visits.filter((x) => !(x.plateNorm === old && has.has(x.date))).map((x) => x.plateNorm === old ? { ...x, plateNorm: target } : x);
      for (const [k, d] of [...photos]) if (k.endsWith(`_${old}`)) { photos.delete(k); const nk = `${k.slice(0, 10)}_${target}`; if (!photos.has(nk)) photos.set(nk, d); }
      for (const m of assignments.values()) { const w = m.get(old); if (w) { m.delete(old); if (!m.has(target)) m.set(target, w); } }
      state.vehicles = [...state.vehicles.filter((x) => x.plateNorm !== old && x.plateNorm !== target), mergeInto(o, t, istanbulDate(clock()))];
      save();
    },
    async deleteVehicles(plates) {
      const del = new Set(plates);
      state.vehicles = state.vehicles.filter((v) => !del.has(v.plateNorm)); save();
    },
    async deactivateVehicle(plateNorm, today) {
      state.vehicles = state.vehicles.map((v) => v.plateNorm === plateNorm ? { ...v, active: false, deactivatedDate: today } : v); save();
    },
    async reactivateVehicle(plateNorm, today) {
      state.vehicles = state.vehicles.map((v) => v.plateNorm === plateNorm ? reactivate(v, today) : v); save();
    },
    async importVehicles(vs) {
      const keys = new Set(vs.map((v) => v.plateNorm));
      state.vehicles = [...state.vehicles.filter((v) => !keys.has(v.plateNorm)), ...vs]; save();
    },

    watchVisits: (date, cb) => watch(() => state.visits.filter((v) => v.date === date).map(toVisit), cb),
    watchDay: (date, cb) => watch(() => dayInfo(date), cb),
    async markArrived(date, plateNorm, uid, washer, details) {
      if (state.visits.some((v) => v.date === date && v.plateNorm === plateNorm)) return;
      const w = washer ?? { uid, name: state.users.find((u) => u.uid === uid)?.name ?? '' };
      state.visits.push({ date, plateNorm, markedAt: clock().toISOString(), markedBy: uid, washedBy: w.uid, washedByName: w.name,
        ...(details ? { km: details.km, checks: [...details.checks] } : {}), ...(details?.photo ? { hasPhoto: true } : {}) });
      if (details?.photo) photos.set(`${date}_${plateNorm}`, details.photo); // fotoğraflar yalnız bellekte
      save();
    },
    watchAssignments: (date, cb) => watch(() => new Map(assignments.get(date) ?? []), cb),
    async assign(date, plates, washer) {
      const m = assignments.get(date) ?? new Map<string, WasherRef>();
      for (const p of plates) { if (washer) m.set(p, { ...washer }); else m.delete(p); }
      assignments.set(date, m); save();
    },
    async loadPhoto(date, plateNorm) { return photos.get(`${date}_${plateNorm}`) ?? null; },
    lastKm: (plateNorm, beforeDate) => lastKmOf(state.visits, plateNorm, beforeDate),
    watchLastKms: (cb) => watch(() => latestKms(state.visits), cb),
    async setWasher(date, plateNorm, washer) {
      state.visits = state.visits.map((v) => v.date === date && v.plateNorm === plateNorm ? { ...v, washedBy: washer.uid, washedByName: washer.name } : v); save();
    },
    watchWashers: (cb) => watch(() => state.users.map((u) => ({ uid: u.uid, name: u.name, active: true })), cb),
    async moveVisit(date, from, to, uid) {
      const v = state.visits.find((x) => x.date === date && x.plateNorm === from);
      if (!v) throw new Error('Kayıt bulunamadı.');
      if (state.visits.some((x) => x.date === date && x.plateNorm === to)) throw new Error('Bu araç bugün zaten yıkandı olarak işaretli.');
      state.visits = state.visits.filter((x) => x !== v);
      state.visits.push({ ...v, plateNorm: to, markedBy: uid });
      const ph = photos.get(`${date}_${from}`);
      photos.delete(`${date}_${from}`);
      if (ph) photos.set(`${date}_${to}`, ph);
      save();
    },
    async unmarkArrived(date, plateNorm) {
      state.visits = state.visits.filter((v) => !(v.date === date && v.plateNorm === plateNorm));
      photos.delete(`${date}_${plateNorm}`); save();
    },
    async loadRange(from, to) {
      const visits = state.visits.filter((v) => v.date >= from && v.date <= to).map(toVisit);
      const days = state.holidays.filter((d) => d >= from && d <= to).map((date) => ({ date, holiday: true }));
      return { visits, days };
    },

    watchSettings: (cb) => watch(() => ({ ...state.settings, checklist: [...state.settings.checklist] }), cb),
    async saveSettings(s) { state.settings = { ...state.settings, ...s }; save(); },
    watchLogo: (cb) => watch(() => state.logo ?? null, cb),
    async saveLogo(d) { state.logo = d; save(); },
    async setHoliday(date, holiday) {
      state.holidays = holiday ? [...new Set([...state.holidays, date])] : state.holidays.filter((d) => d !== date); save();
    },
    async listHolidays() { return [...state.holidays].sort(); },

    async listUsers() { return [...state.users]; },
    async createUser({ login, name, role }) {
      const phone = normalizePhone(login);
      if (!login.includes('@') && !phone) throw new Error('Telefon numarası geçersiz.');
      const email = phone ? undefined : login.trim().toLowerCase();
      if (state.users.some((u) => (phone ? u.phone === phone : u.email === email))) throw new Error(phone ? 'Bu numara zaten kayıtlı.' : 'Bu e-posta zaten kayıtlı.');
      state.users.push({ uid: `demo-${Date.now()}`, name, role, ...(phone ? { phone } : { email }) }); save();
    },
    async changePhone(uid, phone) {
      state.users = state.users.map((u) => u.uid === uid ? { ...u, phone } : u); save();
    },
    async renameUser(uid, name) {
      state.users = state.users.map((u) => u.uid === uid ? { ...u, name } : u); save();
    },
    async setRole(uid, role: Role) {
      state.users = state.users.map((u) => u.uid === uid ? { ...u, role } : u); save();
    },

    async readPlate(image) {
      const ocr = opts.ocr ?? (await import('../lib/tesseract')).ocrInBrowser;
      return ocr(image);
    },

    async enablePush() {
      if (typeof Notification === 'undefined') throw new Error('Bu tarayıcı bildirim desteklemiyor.');
      const p = await Notification.requestPermission().catch(() => 'denied' as NotificationPermission);
      if (p !== 'granted') throw new Error('Bildirim izni verilmedi.');
    },
    async simulateEndOfDay() {
      const date = istanbulDate(clock());
      const summary = summarizeDay(state.vehicles, dayInfo(date), state.visits.map(toVisit));
      const body = summary.holiday ? 'Bugün tatil olarak işaretli; bildirim gönderilmez.' : notificationBody(summary);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && !summary.holiday) {
        try {
          const reg = await navigator.serviceWorker?.getRegistration();
          const opts = { body, data: { url: `/gun/${date}` }, icon: 'icons/icon-192.png' };
          if (reg) await reg.showNotification(NOTIFY_TITLE, opts);
          else new Notification(NOTIFY_TITLE, opts);
        } catch { /* sayfa içinde gösterilir */ }
      }
      return body;
    },
  };
}
