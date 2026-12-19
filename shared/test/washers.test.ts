import { describe, expect, it } from 'vitest';
import { washerReport } from '../src/reports';
import type { Visit, Washer } from '../src/types';

const visit = (date: string, plateNorm: string, markedBy: string, washedBy?: string): Visit => ({
  date, dayKey: Number(date.replaceAll('-', '')), plateNorm, markedAt: new Date(`${date}T10:00:00Z`), markedBy,
  ...(washedBy ? { washedBy, washedByName: washedBy } : {}),
});
const washers: Washer[] = [
  { uid: 'ali', name: 'Ali', active: true },
  { uid: 'veli', name: 'Veli', active: true },
  { uid: 'ayse', name: 'Ayşe', active: true },
];
const days = ['2026-12-21', '2026-12-22', '2026-12-23'];

describe('washerReport', () => {
  const visits = [
    visit('2026-12-21', 'A', 'x', 'ali'), visit('2026-12-21', 'B', 'x', 'ali'), visit('2026-12-21', 'C', 'x', 'ali'),
    visit('2026-12-22', 'D', 'ali'), // eski kayıt: yıkayan yok → işaretleyen sayılır
    visit('2026-12-22', 'E', 'x', 'veli'),
    visit('2026-12-25', 'F', 'x', 'veli'), // aralık dışı
  ];
  const r = washerReport(visits, washers, days);

  it('yıkadığı araç sayısı, çalıştığı gün, gün ortalaması, en yoğun gün', () => {
    expect(r[0]).toEqual({ uid: 'ali', name: 'Ali', washed: 4, daysWorked: 2, perDay: 2, busiestDate: '2026-12-21', busiestCount: 3 });
    expect(r[1]).toMatchObject({ uid: 'veli', washed: 1, daysWorked: 1, perDay: 1, busiestDate: '2026-12-22' });
  });
  it('hiç yıkamayan aktif personel 0 ile listelenir', () => {
    expect(r[2]).toEqual({ uid: 'ayse', name: 'Ayşe', washed: 0, daysWorked: 0, perDay: 0, busiestDate: null, busiestCount: 0 });
  });
  it('listede olmayan kişi "Bilinmeyen" olarak sayılır', () => {
    const x = washerReport([visit('2026-12-21', 'A', 'eski-uid')], washers, days);
    expect(x[0]).toMatchObject({ uid: 'eski-uid', name: 'Bilinmeyen', washed: 1 });
  });
  it('yıkayan listesinde olmayan kişi kayıttaki adıyla gösterilir', () => {
    const r2 = washerReport([{ ...visit('2026-12-21', 'A', 'eski', 'eski'), washedByName: 'Eski Personel' }], [], days);
    expect(r2[0]).toMatchObject({ uid: 'eski', name: 'Eski Personel', washed: 1 });
  });
});
