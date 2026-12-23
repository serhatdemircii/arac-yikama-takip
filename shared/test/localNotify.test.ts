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
      { id: 20261222, date: TUE, at: new Date('2026-12-22T18:00:00+03:00'), body: 'Bu hafta 1/3 araç yıkandı, 2 araç kaldı. Bugün 1 araç yıkandı.' },
      { id: 20261223, date: '2026-12-23', at: new Date('2026-12-23T18:00:00+03:00'), body: 'Bu hafta 1/3 araç yıkandı, 2 araç kaldı. Bugün 0 araç yıkandı.' },
    ]);
  });
  it('saati geçmiş bugün atlanır', () => {
    const plan = planEndOfDay({ vehicles, visits: [], holidays: [], notifyTime: '09:00', now: new Date('2026-12-22T10:00:00+03:00'), days: 2 });
    expect(plan.map((p) => p.date)).toEqual(['2026-12-23']);
  });
  it('tatil ve beklenen aracı olmayan gün atlanır; varsayılan 7 gün', () => {
    const plan = planEndOfDay({ vehicles, visits: [], holidays: ['2026-12-23'], notifyTime: '18:00', now: new Date('2026-12-22T10:00:00+03:00') });
    expect(plan.map((p) => p.date)).toEqual([TUE, '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28']);
    const none = planEndOfDay({ vehicles: [], visits: [], holidays: [], notifyTime: '18:00', now: new Date('2026-12-22T10:00:00+03:00') });
    expect(none).toEqual([]);
  });
});

it('serviste olan araçlar bildirimde ayrıca yazılır', () => {
  const svc = { ...veh('34A4', []), atServiceSince: '2026-12-20' };
  const plan = planEndOfDay({ vehicles: [...vehicles, svc], visits: [visit(TUE, '34A1')], holidays: [], notifyTime: '18:00', now: new Date('2026-12-22T10:00:00+03:00'), days: 1 });
  expect(plan[0].body).toBe('Bu hafta 1/3 araç yıkandı, 2 araç kaldı. Bugün 1 araç yıkandı. 1 araç serviste.');
});

it('hafta tamamlanınca bildirim bunu söyler', () => {
  const plan = planEndOfDay({ vehicles, visits: [visit('2026-12-21', '34A1'), visit(TUE, '34A2'), visit(TUE, '34A3')], holidays: [], notifyTime: '18:00', now: new Date('2026-12-22T10:00:00+03:00'), days: 1 });
  expect(plan[0].body).toBe('Bu hafta tüm araçlar yıkandı (3/3). Bugün 2 araç yıkandı.');
});
