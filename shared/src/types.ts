export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export interface Vehicle {
  plateNorm: string; plate: string; ownerName: string; ownerPhone: string;
  washDays: Weekday[]; note: string; active: boolean;
  createdDate: string; deactivatedDate: string | null;
  /** Daha önce pasif kalıp yeniden aktif edildiği dönemler (iki uç dahil) */
  inactivePeriods?: { from: string; to: string }[];
  /** Serviste ise servise gittiği gün (o gün ve sonrası beklenmez) */
  atServiceSince?: string;
  /** Daha önce serviste kaldığı dönemler (iki uç dahil) */
  atServicePeriods?: { from: string; to: string }[];
  /** Son bakımın yapıldığı km (yoksa bakım takibi yok) */
  lastServiceKm?: number;
  /** Bu araca özel bakım aralığı (yoksa ayarlardaki ortak aralık) */
  serviceIntervalKm?: number;
  /** Personel okuma ekranından eklediyse: ekleyen ve yöneticiye bildirildi mi (yönetici düzenleyince silinir) */
  addedBy?: string; addedByName?: string; addedNotified?: boolean;
}
export interface Visit {
  date: string; dayKey: number; plateNorm: string; markedAt: Date; markedBy: string;
  /** Aracı yıkayan personel (yoksa işaretleyen kişi sayılır) */
  washedBy?: string; washedByName?: string;
  /** Yıkama sırasında okunan kilometre */
  km?: number;
  /** Yapılan kontrol maddeleri (o anki adlarıyla) */
  checks?: string[];
  /** Yıkanmış aracın fotoğrafı var mı (fotoğraf ayrı belgede, yalnız yönetici açar) */
  hasPhoto?: boolean;
}
/** Yıkamada işaretlenecek varsayılan kontrol maddeleri (yönetici Ayarlar'dan değiştirir) */
export const DEFAULT_CHECKLIST: readonly string[] = ['Silecek suyu', 'İçme suyu', 'İç yıkama', 'Dış yıkama'];
export interface Washer { uid: string; name: string; active: boolean }
export interface WasherStat {
  uid: string; name: string; washed: number; daysWorked: number; perDay: number;
  busiestDate: string | null; busiestCount: number;
}
export interface DayInfo { date: string; holiday: boolean; }
export interface DaySummary { date: string; expected: number; arrived: number; missing: string[]; holiday: boolean; inService: number; washedToday: number; }
export interface VehicleStat {
  plateNorm: string; plate: string; ownerName: string;
  expected: number; arrived: number; missed: number; rate: number;
}
export interface OwnerStat { ownerName: string; vehicles: number; expected: number; arrived: number; missed: number; rate: number; }
export type Role = 'staff' | 'admin';
