import type { DaySummary } from './types';

export const NOTIFY_TITLE = 'Günlük yıkama özeti';
export const DEFAULT_NOTIFY_TIME = '18:00';

/** Gün sonu özeti, haftalık: bu hafta kaç araç yıkandı, kaç kaldı; bugün kaç yıkama yapıldı */
export function notificationBody(s: DaySummary): string {
  const missing = s.expected - s.arrived;
  const week = missing === 0
    ? `Bu hafta tüm araçlar yıkandı (${s.expected}/${s.expected}).`
    : `Bu hafta ${s.arrived}/${s.expected} araç yıkandı, ${missing} araç kaldı.`;
  const main = `${week} Bugün ${s.washedToday} araç yıkandı.`;
  return s.inService > 0 ? `${main} ${s.inService} araç serviste.` : main;
}
