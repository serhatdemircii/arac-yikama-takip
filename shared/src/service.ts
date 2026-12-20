// Km'ye göre bakım takibi: son bakım km'si + aralık = sonraki bakım; uyarı mesafesine girince "soon".
import type { Vehicle } from './types';

export const DEFAULT_SERVICE_INTERVAL_KM = 10000;
export const DEFAULT_SERVICE_WARN_KM = 1000;
export type ServiceState = 'none' | 'ok' | 'soon' | 'due';
export interface ServiceStatus { state: ServiceState; nextKm?: number; remaining?: number }

export function serviceStatus(
  v: Pick<Vehicle, 'lastServiceKm' | 'serviceIntervalKm'>, km: number | null, cfg: { intervalKm: number; warnKm: number },
): ServiceStatus {
  if (typeof v.lastServiceKm !== 'number') return { state: 'none' };
  const nextKm = v.lastServiceKm + (v.serviceIntervalKm && v.serviceIntervalKm > 0 ? v.serviceIntervalKm : cfg.intervalKm);
  const remaining = nextKm - Math.max(km ?? v.lastServiceKm, v.lastServiceKm);
  const state: ServiceState = remaining <= 0 ? 'due' : remaining <= cfg.warnKm ? 'soon' : 'ok';
  return { state, nextKm, remaining };
}

/** Aynı sonraki-bakım km'si için aynı eşik bir kez bildirilir; soon → due ve bakım sonrası yeniden bildirilir. */
export function shouldNotify(prev: { nextKm: number; level: 'soon' | 'due' } | undefined, cur: { state: ServiceState; nextKm?: number }): boolean {
  if (cur.state !== 'soon' && cur.state !== 'due') return false;
  if (!prev || prev.nextKm !== cur.nextKm) return true;
  return prev.level === 'soon' && cur.state === 'due';
}

export function serviceMessage(plate: string, s: { state: ServiceState; remaining?: number }): string {
  if (s.state === 'due') return `${plate}: bakım zamanı geldi`;
  return `${plate}: bakıma ${(s.remaining ?? 0).toLocaleString('tr-TR')} km kaldı`;
}
