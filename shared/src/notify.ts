import type { DaySummary } from './types';

export const NOTIFY_TITLE = 'Günlük yıkama özeti';
export const DEFAULT_NOTIFY_TIME = '18:00';

export function notificationBody(s: DaySummary): string {
  const missing = s.expected - s.arrived;
  const main = missing === 0
    ? `Bugün tüm araçlar yıkandı (${s.expected}/${s.expected}).`
    : `Bugün ${missing} araç yıkanmadı (${s.arrived}/${s.expected} yıkandı).`;
  return s.inService > 0 ? `${main} ${s.inService} araç serviste.` : main;
}
