import { describe, expect, it } from 'vitest';
import { planEndOfDay } from '../src/localNotify';
import { dayKeyOf, weekdayOf } from '../src/schedule';
import type { Vehicle, Visit } from '../src/types';

const TUE = '2026-12-22';
const veh = (plateNorm: string, days: number[]): Vehicle => ({
  plateNorm, plate: plateNorm, ownerName: 'X', ownerPhone: '', note: '', washDays: days as Vehicle['washDays'],
  active: true, createdDate: '2026-12-01', deactivatedDate: null,
});
const visit = (date: string, plateNorm: string): Visit => ({ date, dayKey: dayKeyOf(date), plateNorm, markedAt: new Date(), markedBy: 't' });
const tue = weekdayOf(TUE);
const wed = weekdayOf('2026-12-23');
const vehicles = [veh('34A1', [tue]), veh('34A2', [tue]), veh('34A3', [tue, wed])];

describe('planEndOfDay', () => {
  it('bugün gerçek sayılarla, sonraki günler hiç işaretlenmemiş varsayımıyla planlanır', () => {
    const plan = planEndOfDay({ vehicles, visits: [visit(TUE, '34A1')], holidays: [], notifyTime: '18:00', now: new Date('2026-12-22T10:00:00+03:00'), days: 2 });
    expect(plan).toEqual([
      { id: 20261222, date: TUE, at: new Date('2026-12-22T18:00:00+03:00'), body: 'Bugün 2 araç yıkanmadı (1/3 yıkandı).' },
      { id: 20261223, date: '2026-12-23', at: new Date('2026-12-23T18:00:00+03:00'), body: 'Bugün 1 araç yıkanmadı (0/1 yıkandı).' },
    ]);
  });
  it('saati geçmiş bugün atlanır', () => {
    const plan = planEndOfDay({ vehicles, visits: [], holidays: [], notifyTime: '09:00', now: new Date('2026-12-22T10:00:00+03:00'), days: 2 });
    expect(plan.map((p) => p.date)).toEqual(['2026-12-23']);
  });
  it('tatil ve beklenen aracı olmayan gün atlanır; varsayılan 7 gün', () => {
    const plan = planEndOfDay({ vehicles, visits: [], holidays: ['2026-12-23'], notifyTime: '18:00', now: new Date('2026-12-22T10:00:00+03:00') });
    expect(plan.map((p) => p.date)).toEqual([TUE]); // 23 tatil, 29 yedi günün dışında
    const eight = planEndOfDay({ vehicles, visits: [], holidays: ['2026-12-23'], notifyTime: '18:00', now: new Date('2026-12-22T10:00:00+03:00'), days: 8 });
    expect(eight.map((p) => p.date)).toEqual([TUE, '2026-12-29']);
  });
});
