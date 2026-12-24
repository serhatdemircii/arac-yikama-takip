import type { DayInfo, Role, Vehicle, Visit, Washer } from '@ayt/shared';

export type Unsub = () => void;
export interface WasherRef { uid: string; name: string }
export interface AppUser {
  uid: string; name: string; role: Role; email?: string; phone?: string;
  /** Telefon değişikliği sunucuda bekliyor (en geç ~30 dk) ya da yapılamadı */
  pendingPhone?: string; phoneError?: string;
}
export interface Settings {
  notifyTime: string; checklist: string[];
  /** Bakım aralığı ve uyarı mesafesi (yoksa varsayılan 10.000 / 1.000 km) */
  serviceIntervalKm?: number; serviceWarnKm?: number;
  /** Yıkama fotoğrafları kaç gün saklanır (varsayılan 90) */
  photoRetentionDays?: number;
}
/** Yıkama tamamlanırken girilenler */
export interface WashDetails { km: number; checks: string[]; /** yıkanmış aracın fotoğrafı (JPEG data URL) */ photo?: string }
/** login: cep telefonu numarası ya da e-posta */
export interface NewUserInput { login: string; password: string; name: string; role: Role }
export type PushSupport = 'ok' | 'needs_install' | 'unsupported' | 'denied';

export interface LocalState { currentWasher: string | null; lastBackupAt: string | null; problem: string | null }

/** Uygulamanın veri katmanı: Firebase (çok cihaz), yerel (tek cihaz / tablet) ve demo. */
export interface DataStore {
  readonly kind: 'firebase' | 'demo' | 'local';
  now(): Date;

  onAuth(cb: (u: AppUser | null) => void): Unsub;
  /** login: cep telefonu numarası ya da e-posta */
  signIn(login: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** Giriş yapmış kişinin kendi şifresini değiştirir (mevcut şifre doğrulanır) */
  changePassword?(current: string, next: string): Promise<void>;

  watchVehicles(cb: (vs: Vehicle[]) => void): Unsub;
  saveVehicle(v: Vehicle): Promise<void>;
  /** Yanlış girilmiş plakayı düzeltir: araç ve geçmiş yıkama kayıtları (fotoğraflar dahil) yeni plakaya taşınır */
  renameVehicle?(oldPlate: string, v: Vehicle): Promise<void>;
  /** Aynı araç iki plakayla girildiyse: eski kaydın yıkama/fotoğrafları hedefe taşınır, eski araç silinir */
  mergeVehicles?(oldPlate: string, targetPlate: string): Promise<void>;
  deactivateVehicle(plateNorm: string, today: string): Promise<void>;
  reactivateVehicle(plateNorm: string, today: string): Promise<void>;
  importVehicles(vs: Vehicle[]): Promise<void>;
  /** Yalnız yönetici: araçları siler (geçmiş yıkama kayıtları kalır) */
  deleteVehicles(plateNorms: string[]): Promise<void>;

  watchVisits(date: string, cb: (vs: Visit[]) => void): Unsub;
  watchDay(date: string, cb: (d: DayInfo) => void): Unsub;
  markArrived(date: string, plateNorm: string, uid: string, washer?: WasherRef, details?: WashDetails): Promise<void>;
  /** Aracın verilen tarihten önceki son km kaydı (tablet/demo; Firebase'de yok) */
  lastKm?(plateNorm: string, beforeDate: string): number | null;
  /** Her aracın en son km kaydı (plaka → km); tablet/demo */
  watchLastKms?(cb: (m: Map<string, number>) => void): Unsub;
  /** Yalnız yönetici: yıkama fotoğrafı (yoksa ya da silindiyse null). Varsa yıkamada fotoğraf zorunludur. */
  loadPhoto?(date: string, plateNorm: string): Promise<string | null>;
  /** Günlük araç atama (plaka → personel); tek cihaz sürümünde yok */
  watchAssignments?(date: string, cb: (m: Map<string, WasherRef>) => void): Unsub;
  /** Yalnız yönetici: araçları o gün için personele atar (null: atamayı kaldırır) */
  assign?(date: string, plateNorms: string[], washer: WasherRef | null): Promise<void>;
  /** Yalnız yetkili: kaydın yıkayanını düzeltir */
  setWasher(date: string, plateNorm: string, washer: WasherRef, uid: string): Promise<void>;
  watchWashers(cb: (ws: Washer[]) => void): Unsub;
  unmarkArrived(date: string, plateNorm: string, uid: string): Promise<void>;
  /** Yanlış plakaya girilen yıkama kaydını (km, kontrol, fotoğraf, yıkayan) doğru plakaya taşır */
  moveVisit?(date: string, from: string, to: string, uid: string): Promise<void>;
  loadRange(from: string, to: string): Promise<{ visits: Visit[]; days: DayInfo[] }>;

  watchSettings(cb: (s: Settings) => void): Unsub;
  /** Verilen alanları mevcut ayarlarla birleştirerek kaydeder */
  saveSettings(s: Partial<Settings>): Promise<void>;
  setHoliday(date: string, holiday: boolean): Promise<void>;
  listHolidays(): Promise<string[]>;

  listUsers(): Promise<AppUser[]>;
  /** Firebase: ilk kurulum yapılmış mı (yönetici var mı) — giriş yapmadan okunur */
  hasAdmin?(): Promise<boolean>;
  /** Firebase: ilk yöneticiyi oluşturur ve onunla giriş yapar (yalnız kurulumdan önce) */
  /** Kurum logosu (data URL); yoksa null */
  watchLogo?(cb: (dataUrl: string | null) => void): Unsub;
  /** Yalnız yönetici: logoyu kaydeder (null: kaldırır) */
  saveLogo?(dataUrl: string | null): Promise<void>;
  /** Uygulama içi güncelleme bilgisi (meta/surum) */
  appVersion?(): Promise<unknown>;
  createFirstAdmin?(input: { name: string; login: string; password: string }): Promise<void>;
  /** Firebase: kişinin uygulamaya erişimini kaldırır (hesabı kalır, girince boş ekran görür) */
  removeAccess?(uid: string): Promise<void>;
  createUser(input: NewUserInput): Promise<void>;
  setRole(uid: string, role: Role): Promise<void>;
  /** Kullanıcının adını düzeltir (yıkamacı listesindeki ad da değişir) */
  renameUser?(uid: string, name: string): Promise<void>;
  /** Giriş numarasını değiştirir (sunucuda uygulanır; numara 05XXXXXXXXX biçiminde) */
  changePhone?(uid: string, phone: string): Promise<void>;

  /** Fotoğraftaki yazıyı okur; fotoğraf saklanmaz */
  readPlate(image: Blob): Promise<string>;

  enablePush(uid: string): Promise<void>;
  /** Telefon uygulaması: cihazın bildirim jetonunu kullanıcıya ekler */
  addPushToken?(uid: string, token: string): Promise<void>;
  /** İzin zaten verilmişse jetonu sessizce yeniler (jetonlar zamanla değişir) */
  refreshPush?(uid: string): Promise<void>;
  /** Yalnız demo: gün sonu bildirimini hemen üretir ve metnini döndürür */
  simulateEndOfDay?(): Promise<string>;

  // --- Yalnız yerel (tek cihaz) sürüm ---
  /** Yönetici PIN'i belirlenmiş mi (belirlenmemişse ilk kurulum ekranı açılır) */
  hasPin?(): boolean;
  /** PIN'i belirler/değiştirir (4 rakam) ve yönetici kilidini açar */
  setPin?(pin: string): Promise<void>;
  unlock?(pin: string): Promise<boolean>;
  lock?(): void;
  /** Personel ekler (uid yoksa) ya da günceller */
  saveWasher?(w: { uid?: string; name: string; active: boolean }): Promise<Washer>;
  setCurrentWasher?(uid: string | null): void;
  watchLocal?(cb: (s: LocalState) => void): Unsub;
  /** Tüm veriyi (PIN hariç) tek bir metin olarak verir ve yedek tarihini kaydeder */
  exportBackup?(): string;
  /** Yedeği yükler; mevcut verinin yerini alır. Yönetici kilidi açık olmalı. */
  importBackup?(json: string): Promise<void>;
  /** Gün sonu bildirim planı için ham veri (cihaz bildirimi) */
  snapshot?(): { vehicles: Vehicle[]; visits: Visit[]; holidays: string[]; settings: Settings };
}
