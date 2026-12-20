import { formatPlate } from '@ayt/shared';
import type { Vehicle, VehicleStat, Visit } from '@ayt/shared';

export type Sheet = (string | number)[][];

export function toSheetRows(stats: VehicleStat[]): Sheet {
  return [
    ['Plaka', 'Sahibi', 'Beklenen', 'Yıkanan', 'Yıkanmayan', 'Yıkanma Oranı (%)'],
    ...stats.map((s) => [s.plate, s.ownerName, s.expected, s.arrived, s.missed, Math.round(s.rate * 100)]),
  ];
}

/** Her yıkama bir satır: tarih sırasıyla, km ve yapılan kontrol maddeleriyle */
export function toVisitRows(visits: Visit[], vehicles: Vehicle[]): Sheet {
  const byPlate = new Map(vehicles.map((v) => [v.plateNorm, v]));
  const sorted = [...visits].sort((a, b) => a.date.localeCompare(b.date) || a.plateNorm.localeCompare(b.plateNorm));
  return [
    ['Tarih', 'Plaka', 'Sahibi', 'Yıkayan', 'Km', 'Yapılanlar'],
    ...sorted.map((v) => {
      const car = byPlate.get(v.plateNorm);
      return [v.date, car?.plate ?? formatPlate(v.plateNorm), car?.ownerName ?? '', v.washedByName ?? '', v.km ?? '', (v.checks ?? []).join(', ')];
    }),
  ];
}

export async function downloadXlsx(filename: string, sheets: Record<string, Sheet>): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = wb.addWorksheet(name.slice(0, 31));
    rows.forEach((r) => ws.addRow(r));
    ws.getRow(1).font = { bold: true };
    ws.columns.forEach((c, i) => { c.width = Math.max(10, ...rows.map((r) => String(r[i] ?? '').length + 2)); });
  }
  const buf = await wb.xlsx.writeBuffer();
  const { saveFile } = await import('./saveFile');
  await saveFile(filename, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}

/** .xlsx veya .csv dosyasının ilk sayfasını başlık satırına göre nesnelere çevirir */
export async function readRows(file: File): Promise<Record<string, unknown>[]> {
  if (/\.csv$/i.test(file.name)) {
    const text = await file.text();
    const sep = text.split('\n')[0].includes(';') ? ';' : ',';
    const [head, ...lines] = text.split(/\r?\n/).filter((l) => l.trim());
    const keys = head.split(sep).map((k) => k.trim());
    return lines.map((l) => Object.fromEntries(l.split(sep).map((v, i) => [keys[i] ?? `c${i}`, v.trim()])));
  }
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const keys: string[] = [];
  ws.getRow(1).eachCell((c, i) => { keys[i] = String(c.text ?? '').trim(); });
  const out: Record<string, unknown>[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const o: Record<string, unknown> = {};
    row.eachCell({ includeEmpty: true }, (c, i) => { if (keys[i]) o[keys[i]] = c.text; });
    out.push(o);
  });
  return out;
}

export const TEMPLATE: Sheet = [
  ['Plaka', 'Sahibi', 'Telefon', 'Yıkama Günü', 'Not'],
  ['34 ABC 123', 'Ahmet Yılmaz', '05321234567', 'Salı', ''],
  ['06 A 1234', 'Ayşe Kaya', '05331234567', 'Salı, Cuma', 'Servis aracı'],
];
