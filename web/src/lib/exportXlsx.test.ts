import { expect, it } from 'vitest';
import { toSheetRows, toVisitRows } from './exportXlsx';
import type { Vehicle } from '@ayt/shared';

it('toSheetRows başlık ve yuvarlanmış oran üretir', () => {
  const rows = toSheetRows([{ plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'Ali', expected: 3, arrived: 2, missed: 1, rate: 2 / 3 }]);
  expect(rows[0]).toEqual(['Plaka', 'Sahibi', 'Hafta', 'Yıkandığı hafta', 'Yıkanmadığı hafta', 'Yıkanma Oranı (%)']);
  expect(rows[1]).toEqual(['34 ABC 123', 'Ali', 3, 2, 1, 67]);
});

it('toVisitRows her yıkamayı km ve yapılanlarla listeler; km yoksa boş', () => {
  const v: Vehicle = { plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'Ali', ownerPhone: '', note: '', washDays: [2], active: true, createdDate: '2026-12-01', deactivatedDate: null };
  const at = new Date('2026-12-22T09:00:00Z');
  const rows = toVisitRows([
    { date: '2026-12-22', dayKey: 20261222, plateNorm: '34ABC123', markedAt: at, markedBy: 't', washedByName: 'Mehmet', km: 85400, checks: ['İç yıkama', 'Dış yıkama'] },
    { date: '2026-12-15', dayKey: 20261215, plateNorm: '06AB123', markedAt: at, markedBy: 't' },
  ], [v]);
  expect(rows[0]).toEqual(['Tarih', 'Plaka', 'Sahibi', 'Yıkayan', 'Km', 'Yapılanlar']);
  expect(rows[1]).toEqual(['2026-12-15', '06 AB 123', '', '', '', '']);
  expect(rows[2]).toEqual(['2026-12-22', '34 ABC 123', 'Ali', 'Mehmet', 85400, 'İç yıkama, Dış yıkama']);
});
