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

export function addDays(date: string, n: number): string {
  const d = noonUtc(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function isExpected(v: Vehicle, date: string): boolean {
  if (date < v.createdDate) return false;
  if (v.deactivatedDate !== null && date >= v.deactivatedDate) return false;
  if (!v.active && v.deactivatedDate === null) return false;
  if (v.inactivePeriods?.some((p) => date >= p.from && date <= p.to)) return false;
  return v.washDays.includes(weekdayOf(date));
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
