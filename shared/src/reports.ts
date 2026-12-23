import { expectedVehicles, isActiveOn, isInService, weekStart } from './schedule';
import { formatPlate } from './plate';
import type { DayInfo, DaySummary, OwnerStat, Vehicle, VehicleStat, Visit, Washer, WasherStat } from './types';

const rateOf = (expected: number, arrived: number) => (expected === 0 ? 1 : arrived / expected);

/**
 * Günün durumu, haftalık: her araç haftada bir kez yıkanır, sayaç pazartesi sıfırlanır.
 * `visits` haftanın önceki günlerini de içerebilir; pazartesiden bu güne kadarki kayıtlar sayılır.
 */
export function summarizeDay(vehicles: Vehicle[], day: DayInfo, visits: Visit[]): DaySummary {
  const from = weekStart(day.date);
  const seen = new Set(visits.filter((v) => v.date >= from && v.date <= day.date).map((v) => v.plateNorm));
  const expected = expectedVehicles(vehicles, day);
  const missing = expected.filter((v) => !seen.has(v.plateNorm)).map((v) => v.plateNorm);
  const inService = day.holiday ? 0 : vehicles.filter((v) => isActiveOn(v, day.date) && isInService(v, day.date)).length;
  const washedToday = visits.filter((v) => v.date === day.date).length;
  return { date: day.date, expected: expected.length, arrived: expected.length - missing.length, missing, holiday: day.holiday, inService, washedToday };
}

/**
 * Araç başına haftalık durum: dönemdeki her hafta (pazartesi başlar) araç bir kez beklenir —
 * o haftanın dönem içindeki tatil olmayan bir gününde etkin ve serviste değilse. O hafta yıkandıysa sayılır.
 */
export function periodReport(vehicles: Vehicle[], days: DayInfo[], visits: Visit[]): VehicleStat[] {
  const weeks = new Map<string, DayInfo[]>();
  for (const d of days) { const w = weekStart(d.date); weeks.set(w, [...(weeks.get(w) ?? []), d]); }
  const stats = new Map<string, VehicleStat>();
  for (const [, wdays] of weeks) {
    const dates = new Set(wdays.map((d) => d.date));
    const seen = new Set(visits.filter((v) => dates.has(v.date)).map((v) => v.plateNorm));
    const due = new Map<string, Vehicle>();
    for (const d of wdays) for (const v of expectedVehicles(vehicles, d)) due.set(v.plateNorm, v);
    for (const v of due.values()) {
      let s = stats.get(v.plateNorm);
      if (!s) {
        s = { plateNorm: v.plateNorm, plate: v.plate, ownerName: v.ownerName, expected: 0, arrived: 0, missed: 0, rate: 1 };
        stats.set(v.plateNorm, s);
      }
      s.expected++;
      if (seen.has(v.plateNorm)) s.arrived++;
      else s.missed++;
    }
  }
  const list = [...stats.values()];
  for (const s of list) s.rate = rateOf(s.expected, s.arrived);
  return list.sort((a, b) => a.rate - b.rate || b.missed - a.missed || a.plateNorm.localeCompare(b.plateNorm));
}

const ownerKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');

export function ownerReport(stats: VehicleStat[]): OwnerStat[] {
  const map = new Map<string, OwnerStat>();
  for (const s of stats) {
    const key = ownerKey(s.ownerName);
    let o = map.get(key);
    if (!o) {
      o = { ownerName: s.ownerName.trim().replace(/\s+/g, ' '), vehicles: 0, expected: 0, arrived: 0, missed: 0, rate: 1 };
      map.set(key, o);
    }
    o.vehicles++; o.expected += s.expected; o.arrived += s.arrived; o.missed += s.missed;
  }
  const list = [...map.values()];
  for (const o of list) o.rate = rateOf(o.expected, o.arrived);
  return list.sort((a, b) => a.rate - b.rate || b.missed - a.missed || a.ownerName.localeCompare(b.ownerName, 'tr'));
}

export function worstOffenders(stats: VehicleStat[], limit: number): VehicleStat[] {
  return stats.filter((s) => s.missed > 0)
    .sort((a, b) => b.missed - a.missed || a.rate - b.rate || a.plateNorm.localeCompare(b.plateNorm))
    .slice(0, limit);
}

/** Yıkayan kişi: kayıtta yoksa işaretleyen kişi */
export const washerOf = (v: Visit) => v.washedBy ?? v.markedBy;

/** Seçilen günlerde her personelin yıkadığı araç sayısı, çalıştığı gün, gün ortalaması, en yoğun günü. */
export function washerReport(visits: Visit[], washers: Washer[], days: string[]): WasherStat[] {
  const inRange = new Set(days);
  const names = new Map(washers.map((w) => [w.uid, w.name]));
  const perPerson = new Map<string, Map<string, number>>();
  for (const w of washers) if (w.active) perPerson.set(w.uid, new Map());
  for (const v of visits) {
    if (!inRange.has(v.date)) continue;
    const uid = washerOf(v);
    if (v.washedBy && v.washedByName && !names.has(uid)) names.set(uid, v.washedByName);
    const byDay = perPerson.get(uid) ?? new Map<string, number>();
    byDay.set(v.date, (byDay.get(v.date) ?? 0) + 1);
    perPerson.set(uid, byDay);
  }
  const out: WasherStat[] = [];
  for (const [uid, byDay] of perPerson) {
    let washed = 0; let busiestDate: string | null = null; let busiestCount = 0;
    for (const [d, n] of [...byDay].sort(([a], [b]) => a.localeCompare(b))) {
      washed += n;
      if (n > busiestCount) { busiestCount = n; busiestDate = d; }
    }
    const daysWorked = byDay.size;
    out.push({ uid, name: names.get(uid) ?? 'Bilinmeyen', washed, daysWorked,
      perDay: daysWorked ? Math.round((washed / daysWorked) * 10) / 10 : 0, busiestDate, busiestCount });
  }
  return out.sort((a, b) => b.washed - a.washed || a.name.localeCompare(b.name, 'tr'));
}

export interface KmStat {
  plateNorm: string; plate: string; ownerName: string;
  firstKm: number; lastKm: number; driven: number; readings: number; lastDate: string;
}

/** Dönemdeki km okumalarından araç başına ilk/son km ve yapılan km (çoktan aza) */
export function kmReport(visits: Visit[], vehicles: Vehicle[]): KmStat[] {
  const byPlate = new Map(vehicles.map((v) => [v.plateNorm, v]));
  const groups = new Map<string, Visit[]>();
  for (const v of visits) {
    if (typeof v.km !== 'number') continue;
    const g = groups.get(v.plateNorm) ?? [];
    g.push(v); groups.set(v.plateNorm, g);
  }
  const out: KmStat[] = [];
  for (const [p, g] of groups) {
    g.sort((a, b) => a.date.localeCompare(b.date));
    const car = byPlate.get(p);
    const firstKm = g[0].km!, lastKm = g[g.length - 1].km!;
    out.push({ plateNorm: p, plate: car?.plate ?? formatPlate(p), ownerName: car?.ownerName ?? '',
      firstKm, lastKm, driven: Math.max(0, lastKm - firstKm), readings: g.length, lastDate: g[g.length - 1].date });
  }
  return out.sort((a, b) => b.driven - a.driven || a.plateNorm.localeCompare(b.plateNorm));
}
