import type { DaySummary } from './types';

export const NOTIFY_TITLE = 'Yıkama günü özeti';
export const DEFAULT_NOTIFY_TIME = '18:00';

export function notificationBody(s: DaySummary): string {
  const missing = s.expected - s.arrived;
  return missing === 0
    ? `Bugün tüm araçlar geldi (${s.expected}/${s.expected}).`
    : `Bugün ${missing} araç yıkamaya gelmedi (${s.arrived}/${s.expected} geldi).`;
}
