import type { DayInfo, Vehicle, Weekday } from './types';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
});

/** İstanbul saatine göre tarih, YYYY-MM-DD */
export function istanbulDate(now: Date): string {
  return fmt.format(now);
}

/** İstanbul saatine göre HH:MM */
export function istanbulTime(now: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(now);
}

export function dayKeyOf(date: string): number {
  return Number(date.replaceAll('-', ''));
}

function noonUtc(date: string): Date {
  return new Date(`${date}T12:00:00Z`);
}

export function weekdayOf(date: string): Weekday {
  return noonUtc(date).getUTCDay() as Weekday;
}

/** Haftanın ilk günü (pazartesi): haftalık sayaç her pazartesi sıfırlanır */
export function weekStart(date: string): string {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}

export function addDays(date: string, n: number): string {
  const d = noonUtc(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function isExpected(v: Vehicle, date: string): boolean {
  return isActiveOn(v, date) && !isInService(v, date);
}

/** O gün kayıtlı ve aktif mi (serviste olup olmadığına bakmaz) */
export function isActiveOn(v: Vehicle, date: string): boolean {
  if (date < v.createdDate) return false;
  if (v.deactivatedDate !== null && date >= v.deactivatedDate) return false;
  if (!v.active && v.deactivatedDate === null) return false;
  return !v.inactivePeriods?.some((p) => date >= p.from && date <= p.to);
}

/** O gün serviste mi (şu an serviste ya da geçmiş bir servis döneminde) */
export function isInService(v: Vehicle, date: string): boolean {
  if (v.atServiceSince && date >= v.atServiceSince) return true;
  return v.atServicePeriods?.some((p) => date >= p.from && date <= p.to) ?? false;
}

/** Aracı bugünden itibaren serviste işaretler. */
export function sendToService(v: Vehicle, today: string): Vehicle {
  return { ...v, atServiceSince: today };
}

/** Servisten döner: bugünden itibaren yeniden beklenir, servis dönemi saklanır. */
export function returnFromService(v: Vehicle, today: string): Vehicle {
  const { atServiceSince: since, ...rest } = v;
  const periods = [...(v.atServicePeriods ?? [])];
  if (since && since < today) periods.push({ from: since, to: addDays(today, -1) });
  return { ...rest, atServicePeriods: periods };
}

export function expectedVehicles(vehicles: Vehicle[], day: DayInfo): Vehicle[] {
  if (day.holiday) return [];
  return vehicles.filter((v) => isExpected(v, day.date));
}

export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Pasif aracı yeniden aktif eder; pasif kaldığı dönemi geçmiş raporlar için saklar. */
export function reactivate(v: Vehicle, today: string): Vehicle {
  const periods = [...(v.inactivePeriods ?? [])];
  if (v.deactivatedDate && v.deactivatedDate < today) periods.push({ from: v.deactivatedDate, to: addDays(today, -1) });
  return { ...v, active: true, deactivatedDate: null, inactivePeriods: periods };
}

/** Aynı aracın iki kaydı birleşirken hedef kayıt kalır; boş alanları eski kayıttan doldurulur, eski aktifse hedef de aktif olur. */
export function mergeInto(old: Vehicle, target: Vehicle, today: string): Vehicle {
  const base = !target.active && old.active ? reactivate(target, today) : target;
  return { ...base, ownerName: base.ownerName || old.ownerName, ownerPhone: base.ownerPhone || old.ownerPhone, note: base.note || old.note,
    ...(base.lastServiceKm == null && old.lastServiceKm != null ? { lastServiceKm: old.lastServiceKm } : {}),
    ...(base.serviceIntervalKm == null && old.serviceIntervalKm != null ? { serviceIntervalKm: old.serviceIntervalKm } : {}) };
}
