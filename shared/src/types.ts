export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export interface Vehicle {
  plateNorm: string; plate: string; ownerName: string; ownerPhone: string;
  washDays: Weekday[]; note: string; active: boolean;
  createdDate: string; deactivatedDate: string | null;
  /** Daha önce pasif kalıp yeniden aktif edildiği dönemler (iki uç dahil) */
  inactivePeriods?: { from: string; to: string }[];
}
export interface Visit {
  date: string; dayKey: number; plateNorm: string; markedAt: Date; markedBy: string;
  /** Aracı yıkayan personel (yoksa işaretleyen kişi sayılır) */
  washedBy?: string; washedByName?: string;
}
export interface Washer { uid: string; name: string; active: boolean }
export interface WasherStat {
  uid: string; name: string; washed: number; daysWorked: number; perDay: number;
  busiestDate: string | null; busiestCount: number;
}
export interface DayInfo { date: string; holiday: boolean; }
export interface DaySummary { date: string; expected: number; arrived: number; missing: string[]; holiday: boolean; }
export interface VehicleStat {
  plateNorm: string; plate: string; ownerName: string;
  expected: number; arrived: number; missed: number; rate: number;
}
export interface OwnerStat { ownerName: string; vehicles: number; expected: number; arrived: number; missed: number; rate: number; }
export type Role = 'staff' | 'admin';
