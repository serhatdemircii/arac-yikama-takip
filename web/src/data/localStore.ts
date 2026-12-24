import { dayKeyOf, DEFAULT_CHECKLIST, DEFAULT_NOTIFY_TIME, istanbulDate, mergeInto, reactivate } from '@ayt/shared';
import type { DayInfo, Vehicle, Visit, Washer } from '@ayt/shared';
import type { AppUser, DataStore, LocalState, Settings, Unsub } from './store';

/** Verinin cihazda nerede durduğu (tablette uygulama klasöründe bir dosya, tarayıcıda localStorage). */
export interface Persist {
  load(): Promise<string | null>;
  save(data: string): Promise<void>;
  /** Okunamayan veri dosyasının bir kopyasını ayrı saklar (üzerine yazılıp kaybolmasın) */
  quarantine?(raw: string, now: Date): Promise<void>;
}

export function memoryPersist(initial: string | null = null): Persist & { data: string | null } {
  const p = {
    data: initial,
    async load() { return p.data; },
    async save(d: string) { p.data = d; },
  };
  return p;
}

export function localStoragePersist(key = 'ayt-yerel-v1'): Persist {
  return {
    async load() { try { return localStorage.getItem(key); } catch { return null; } },
    async save(d) { localStorage.setItem(key, d); },
  };
}

type StoredVisit = { date: string; plateNorm: string; markedAt: string; markedBy: string; washedBy?: string; washedByName?: string; km?: number; checks?: string[] };

interface Data {
  vehicles: Vehicle[];
  visits: StoredVisit[];
  holidays: string[];
  settings: Settings;
  washers: Washer[];
}
interface State extends Data {
  version: 1;
  pin: { salt: string; hash: string } | null;
  currentWasher: string | null;
  lastBackupAt: string | null;
}

const BACKUP_APP = 'yikama-takip';
const NOT_BACKUP = 'Bu dosya bir FiloWash yedeği değil.';

const empty = (): State => ({
  version: 1, vehicles: [], visits: [], holidays: [], settings: { notifyTime: DEFAULT_NOTIFY_TIME, checklist: [...DEFAULT_CHECKLIST] }, washers: [],
  pin: null, currentWasher: null, lastBackupAt: null,
});

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const randomHex = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Eski sürüm verilerinde olmayan alanları tamamlar */
function withDefaults(d: State): State {
  const e = empty();
  return { ...e, ...d, settings: { ...e.settings, ...d.settings } };
}

/** Her aracın en son tarihli km kaydı */
export function latestKms(visits: { date: string; plateNorm: string; km?: number }[]): Map<string, number> {
  const best = new Map<string, { date: string; km: number }>();
  for (const v of visits) {
    if (v.km === undefined) continue;
    const b = best.get(v.plateNorm);
    if (!b || v.date > b.date) best.set(v.plateNorm, { date: v.date, km: v.km });
  }
  return new Map([...best].map(([p, b]) => [p, b.km]));
}

/** Aracın verilen tarihten önceki en son km kaydı */
export function lastKmOf(visits: { date: string; plateNorm: string; km?: number }[], plateNorm: string, beforeDate: string): number | null {
  let best: { date: string; km: number } | null = null;
  for (const v of visits) {
    if (v.plateNorm !== plateNorm || v.date >= beforeDate || v.km === undefined) continue;
    if (!best || v.date > best.date) best = { date: v.date, km: v.km };
  }
  return best?.km ?? null;
}

function isData(x: unknown): x is Data {
  const d = x as Data;
  return !!d && Array.isArray(d.vehicles) && Array.isArray(d.visits) && Array.isArray(d.holidays)
    && Array.isArray(d.washers) && !!d.settings && typeof d.settings.notifyTime === 'string';
}

/** Tek cihazda (tablet) internetsiz çalışan veri katmanı. Giriş yoktur; yönetici işlemleri PIN ile açılır. */
export async function createLocalStore(opts: {
  persist: Persist; clock?: () => Date; ocr?: (image: Blob) => Promise<string>;
}): Promise<DataStore> {
  const clock = opts.clock ?? (() => new Date());
  let state: State = empty();
  /** Kullanıcıya gösterilecek veri sorunu (okunamayan dosya, kaydedilemeyen değişiklik) */
  let problem: string | null = null;
  const raw = await opts.persist.load().catch(() => null);
  if (raw) {
    let parsed: unknown = null;
    try { parsed = JSON.parse(raw); } catch { /* aşağıda bozuk sayılır */ }
    if (isData(parsed)) state = withDefaults(parsed as State);
    else {
      await opts.persist.quarantine?.(raw, clock()).catch((e) => console.error('Bozuk veri saklanamadı', e));
      problem = 'Kayıtlı veri okunamadı. Bozuk dosya ayrıca saklandı; son yedeğinizi Ayarlar → Yedek bölümünden yükleyin.';
    }
  }
  let unlocked = false;
  const listeners = new Set<() => void>();
  let saving: Promise<void> = Promise.resolve();
  const notify = () => listeners.forEach((l) => l());
  const SAVE_FAILED = 'Son değişiklik kaydedilemedi. Tableti yeniden başlatıp tekrar deneyin; sorun sürerse yedek alın.';
  const save = () => {
    const snapshot = JSON.stringify(state);
    const attempt = saving.catch(() => {}).then(() => opts.persist.save(snapshot));
    saving = attempt;
    notify();
    return attempt.then(
      () => { if (problem === SAVE_FAILED) { problem = null; notify(); } },
      (e) => { console.error('Veri kaydedilemedi', e); problem = SAVE_FAILED; notify(); throw new Error(SAVE_FAILED); },
    );
  };
  const watch = <T,>(get: () => T, cb: (v: T) => void): Unsub => {
    const l = () => cb(get());
    listeners.add(l); l();
    return () => { listeners.delete(l); };
  };
  const me = (): AppUser => ({ uid: 'tablet', name: unlocked ? 'Yönetici' : 'Tablet', role: unlocked ? 'admin' : 'staff' });
  const toVisit = (v: StoredVisit): Visit => ({
    date: v.date, dayKey: dayKeyOf(v.date), plateNorm: v.plateNorm, markedAt: new Date(v.markedAt), markedBy: v.markedBy,
    ...(v.washedBy ? { washedBy: v.washedBy, washedByName: v.washedByName } : {}),
    ...(v.km !== undefined ? { km: v.km } : {}), ...(v.checks ? { checks: [...v.checks] } : {}),
  });
  const dayInfo = (date: string): DayInfo => ({ date, holiday: state.holidays.includes(date) });
  const requireAdmin = () => { if (!unlocked) throw new Error('Yönetici kilidi kapalı. Önce PIN ile açın.'); };
  const notHere = async (): Promise<never> => { throw new Error('Bu işlem tablet sürümünde yok.'); };

  return {
    kind: 'local',
    now: clock,

    onAuth: (cb) => watch(me, cb),
    signIn: notHere,
    async signOut() { unlocked = false; notify(); },

    watchVehicles: (cb) => watch(() => [...state.vehicles], cb),
    async renameVehicle(old, v) {
      if (state.vehicles.some((x) => x.plateNorm === v.plateNorm)) throw new Error('Bu plaka zaten kayıtlı');
      state.vehicles = [...state.vehicles.filter((x) => x.plateNorm !== old), v];
      state.visits = state.visits.map((x) => x.plateNorm === old ? { ...x, plateNorm: v.plateNorm } : x);
      await save();
    },
    async mergeVehicles(old, target) {
      const o = state.vehicles.find((x) => x.plateNorm === old); const t = state.vehicles.find((x) => x.plateNorm === target);
      if (!o || !t) throw new Error('Araç bulunamadı.');
      const has = new Set(state.visits.filter((x) => x.plateNorm === target).map((x) => x.date));
      state.visits = state.visits.filter((x) => !(x.plateNorm === old && has.has(x.date))).map((x) => x.plateNorm === old ? { ...x, plateNorm: target } : x);
      state.vehicles = [...state.vehicles.filter((x) => x.plateNorm !== old && x.plateNorm !== target), mergeInto(o, t, istanbulDate(clock()))];
      await save();
    },
    async deleteVehicles(plates) {
      const del = new Set(plates);
      state.vehicles = state.vehicles.filter((v) => !del.has(v.plateNorm)); await save();
    },
    async saveVehicle(v) { state.vehicles = [...state.vehicles.filter((x) => x.plateNorm !== v.plateNorm), v]; await save(); },
    async deactivateVehicle(plateNorm, today) {
      state.vehicles = state.vehicles.map((v) => v.plateNorm === plateNorm ? { ...v, active: false, deactivatedDate: today } : v); await save();
    },
    async reactivateVehicle(plateNorm, today) {
      state.vehicles = state.vehicles.map((v) => v.plateNorm === plateNorm ? reactivate(v, today) : v); await save();
    },
    async importVehicles(vs) {
      const keys = new Set(vs.map((v) => v.plateNorm));
      state.vehicles = [...state.vehicles.filter((v) => !keys.has(v.plateNorm)), ...vs]; await save();
    },

    watchVisits: (date, cb) => watch(() => state.visits.filter((v) => v.date === date).map(toVisit), cb),
    watchDay: (date, cb) => watch(() => dayInfo(date), cb),
    async markArrived(date, plateNorm, uid, washer, details) {
      if (state.visits.some((v) => v.date === date && v.plateNorm === plateNorm)) return;
      const w = washer ?? state.washers.find((x) => x.uid === state.currentWasher && x.active);
      if (!w) throw new Error('Önce yıkayanı seçin.');
      state.visits.push({
        date, plateNorm, markedAt: clock().toISOString(), markedBy: uid, washedBy: w.uid, washedByName: w.name,
        ...(details ? { km: details.km, checks: [...details.checks] } : {}),
      });
      await save();
    },
    lastKm: (plateNorm, beforeDate) => lastKmOf(state.visits, plateNorm, beforeDate),
    watchLastKms: (cb) => watch(() => latestKms(state.visits), cb),
    async setWasher(date, plateNorm, washer) {
      state.visits = state.visits.map((v) => v.date === date && v.plateNorm === plateNorm ? { ...v, washedBy: washer.uid, washedByName: washer.name } : v);
      await save();
    },
    watchWashers: (cb) => watch(() => state.washers.map((w) => ({ ...w })), cb),
    async moveVisit(date, from, to, uid) {
      const v = state.visits.find((x) => x.date === date && x.plateNorm === from);
      if (!v) throw new Error('Kayıt bulunamadı.');
      if (state.visits.some((x) => x.date === date && x.plateNorm === to)) throw new Error('Bu araç bugün zaten yıkandı olarak işaretli.');
      state.visits = [...state.visits.filter((x) => x !== v), { ...v, plateNorm: to, markedBy: uid }];
      await save();
    },
    async unmarkArrived(date, plateNorm) {
      state.visits = state.visits.filter((v) => !(v.date === date && v.plateNorm === plateNorm)); await save();
    },
    async loadRange(from, to) {
      return {
        visits: state.visits.filter((v) => v.date >= from && v.date <= to).map(toVisit),
        days: state.holidays.filter((d) => d >= from && d <= to).map((date) => ({ date, holiday: true })),
      };
    },

    watchSettings: (cb) => watch(() => ({ ...state.settings, checklist: [...state.settings.checklist] }), cb),
    async saveSettings(s) { state.settings = { ...state.settings, ...s }; await save(); },
    async setHoliday(date, holiday) {
      state.holidays = holiday ? [...new Set([...state.holidays, date])] : state.holidays.filter((d) => d !== date); await save();
    },
    async listHolidays() { return [...state.holidays].sort(); },

    async listUsers() { return []; },
    createUser: notHere,
    setRole: notHere,

    async readPlate(image) {
      const ocr = opts.ocr ?? (await import('../lib/tesseract')).ocrInBrowser;
      return ocr(image);
    },
    enablePush: notHere,

    hasPin: () => state.pin !== null,
    async setPin(pin) {
      if (!/^\d{4}$/.test(pin)) throw new Error('PIN 4 rakam olmalı.');
      if (state.pin) requireAdmin();
      const salt = randomHex();
      state.pin = { salt, hash: await sha256(salt + pin) };
      unlocked = true;
      await save();
    },
    async unlock(pin) {
      if (!state.pin) return false;
      const ok = (await sha256(state.pin.salt + pin)) === state.pin.hash;
      if (ok) { unlocked = true; notify(); }
      return ok;
    },
    lock() { if (unlocked) { unlocked = false; notify(); } },
    async saveWasher(w) {
      const name = w.name.trim();
      if (!name) throw new Error('Ad boş olamaz.');
      const saved: Washer = { uid: w.uid ?? `p-${Date.now().toString(36)}-${randomHex().slice(0, 4)}`, name, active: w.active };
      const exists = state.washers.some((x) => x.uid === saved.uid);
      state.washers = exists ? state.washers.map((x) => (x.uid === saved.uid ? saved : x)) : [...state.washers, saved];
      if (!saved.active && state.currentWasher === saved.uid) state.currentWasher = null;
      await save();
      return saved;
    },
    setCurrentWasher(uid) { state.currentWasher = uid; void save().catch(() => {}); },
    watchLocal: (cb) => watch((): LocalState => ({ currentWasher: state.currentWasher, lastBackupAt: state.lastBackupAt, problem }), cb),
    exportBackup() {
      const { vehicles, visits, holidays, settings, washers } = state;
      const text = JSON.stringify({ app: BACKUP_APP, version: 1, exportedAt: clock().toISOString(), data: { vehicles, visits, holidays, settings, washers } });
      state.lastBackupAt = clock().toISOString();
      void save().catch(() => {});
      return text;
    },
    async importBackup(json) {
      requireAdmin();
      let parsed: { app?: string; data?: unknown };
      try { parsed = JSON.parse(json); } catch { throw new Error(NOT_BACKUP); }
      if (parsed?.app !== BACKUP_APP || !isData(parsed.data)) throw new Error(NOT_BACKUP);
      const d = parsed.data;
      state = { ...state, vehicles: d.vehicles, visits: d.visits, holidays: d.holidays, settings: { ...empty().settings, ...d.settings }, washers: d.washers };
      if (!state.washers.some((w) => w.uid === state.currentWasher)) state.currentWasher = null;
      await save();
    },
    snapshot() {
      return { vehicles: state.vehicles, visits: state.visits.map(toVisit), holidays: state.holidays, settings: state.settings };
    },
  };
}
