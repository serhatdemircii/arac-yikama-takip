import type { DayInfo, Role, Vehicle, Visit, Washer } from '@ayt/shared';

export type Unsub = () => void;
export interface WasherRef { uid: string; name: string }
export interface AppUser { uid: string; name: string; role: Role; email?: string }
export interface Settings { notifyTime: string }
export interface NewUserInput { email: string; password: string; name: string; role: Role }
export type PushSupport = 'ok' | 'needs_install' | 'unsupported' | 'denied';

/** Uygulamanın veri katmanı. Firebase (gerçek) ve demo (tarayıcıda) uygulamaları var. */
export interface DataStore {
  readonly kind: 'firebase' | 'demo';
  now(): Date;

  onAuth(cb: (u: AppUser | null) => void): Unsub;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;

  watchVehicles(cb: (vs: Vehicle[]) => void): Unsub;
  saveVehicle(v: Vehicle): Promise<void>;
  deactivateVehicle(plateNorm: string, today: string): Promise<void>;
  reactivateVehicle(plateNorm: string, today: string): Promise<void>;
  importVehicles(vs: Vehicle[]): Promise<void>;

  watchVisits(date: string, cb: (vs: Visit[]) => void): Unsub;
  watchDay(date: string, cb: (d: DayInfo) => void): Unsub;
  markArrived(date: string, plateNorm: string, uid: string, washer?: WasherRef): Promise<void>;
  /** Yalnız yetkili: kaydın yıkayanını düzeltir */
  setWasher(date: string, plateNorm: string, washer: WasherRef, uid: string): Promise<void>;
  watchWashers(cb: (ws: Washer[]) => void): Unsub;
  unmarkArrived(date: string, plateNorm: string, uid: string): Promise<void>;
  loadRange(from: string, to: string): Promise<{ visits: Visit[]; days: DayInfo[] }>;

  watchSettings(cb: (s: Settings) => void): Unsub;
  saveSettings(s: Settings): Promise<void>;
  setHoliday(date: string, holiday: boolean): Promise<void>;
  listHolidays(): Promise<string[]>;

  listUsers(): Promise<AppUser[]>;
  createUser(input: NewUserInput): Promise<void>;
  setRole(uid: string, role: Role): Promise<void>;

  /** Fotoğraftaki yazıyı okur; fotoğraf saklanmaz */
  readPlate(image: Blob): Promise<string>;

  enablePush(uid: string): Promise<void>;
  /** İzin zaten verilmişse jetonu sessizce yeniler (jetonlar zamanla değişir) */
  refreshPush?(uid: string): Promise<void>;
  /** Yalnız demo: gün sonu bildirimini hemen üretir ve metnini döndürür */
  simulateEndOfDay?(): Promise<string>;
}
