import { expect, it } from 'vitest';
import { toSheetRows } from './exportXlsx';

it('toSheetRows başlık ve yuvarlanmış oran üretir', () => {
  const rows = toSheetRows([{ plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'Ali', expected: 3, arrived: 2, missed: 1, rate: 2 / 3 }]);
  expect(rows[0]).toEqual(['Plaka', 'Sahibi', 'Beklenen', 'Yıkanan', 'Yıkanmayan', 'Yıkanma Oranı (%)']);
  expect(rows[1]).toEqual(['34 ABC 123', 'Ali', 3, 2, 1, 67]);
});
