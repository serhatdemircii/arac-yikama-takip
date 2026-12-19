import { addDays, dayKeyOf, istanbulDate } from './schedule';
import { summarizeDay } from './reports';
import { notificationBody } from './notify';
import type { Vehicle, Visit } from './types';

export interface PlannedNotification { id: number; date: string; at: Date; body: string }

/**
 * Sunucusuz (tek cihaz) sürüm için gün sonu bildirimlerini planlar: bugünden başlayarak `days` gün.
 * Bugünün metni gerçek kayıtlarla, sonraki günlerinki hiç işaretleme yapılmamış varsayımıyla yazılır
 * (uygulama o gün hiç açılmazsa doğru sayı budur; açılırsa plan yeniden kurulur).
 * Saati geçmiş gün, tatil ve beklenen aracı olmayan gün atlanır. Saat İstanbul saatidir (UTC+3).
 */
export function planEndOfDay(input: {
  vehicles: Vehicle[]; visits: Visit[]; holidays: string[]; notifyTime: string; now: Date; days?: number;
}): PlannedNotification[] {
  const { vehicles, visits, holidays, notifyTime, now, days = 7 } = input;
  const today = istanbulDate(now);
  const out: PlannedNotification[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const at = new Date(`${date}T${notifyTime}:00+03:00`);
    if (at <= now || holidays.includes(date)) continue;
    const summary = summarizeDay(vehicles, { date, holiday: false }, visits.filter((v) => v.date === date));
    if (summary.expected === 0) continue;
    out.push({ id: dayKeyOf(date), date, at, body: notificationBody(summary) });
  }
  return out;
}
