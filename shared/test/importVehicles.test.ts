import { describe, it, expect } from 'vitest';
import { parseWashDays, parseVehicleRows } from '../src/importVehicles';

describe('parseWashDays', () => {
  it('virgüllü Türkçe gün adları', () => expect(parseWashDays('Salı, Cuma')).toEqual([2, 5]));
  it('küçük harf', () => expect(parseWashDays('pazartesi')).toEqual([1]));
  it('ASCII yazım', () => expect(parseWashDays('sali')).toEqual([2]));
  it('kısaltmalar', () => expect(parseWashDays('Pzt Çrş Cmt')).toEqual([1, 3, 6]));
  it('okunamayan gün → null', () => expect(parseWashDays('Ctesi')).toBeNull());
  it('boş → null', () => expect(parseWashDays('')).toBeNull());
});

describe('parseVehicleRows', () => {
  const today = '2026-12-19';
  it('geçerli satırı araca çevirir (başlıklar büyük/küçük harf duyarsız)', () => {
    const r = parseVehicleRows([{ PLAKA: '34 abc 123', sahibi: 'Ali', 'Telefon': 5321234567, 'Yıkama Günü': 'Salı', Not: 'x' }], new Set(), today);
    expect(r.errors).toEqual([]);
    expect(r.vehicles).toEqual([{
      plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'Ali', ownerPhone: '5321234567',
      washDays: [2], note: 'x', active: true, createdDate: today, deactivatedDate: null,
    }]);
  });
  it('dosya içinde yinelenen plakayı hata yapar', () => {
    const r = parseVehicleRows([
      { Plaka: '34 abc 123', Sahibi: 'A', 'Yikama Gunu': 'Salı' },
      { Plaka: '34-ABC-123', Sahibi: 'B', 'Yikama Gunu': 'Salı' },
    ], new Set(), today);
    expect(r.vehicles).toHaveLength(1);
    expect(r.errors).toEqual([{ row: 3, message: 'Yinelenen plaka: 34 ABC 123' }]);
  });
  it('kayıtlı plakayı hata yapar', () => {
    const r = parseVehicleRows([{ Plaka: '34ABC123', 'Yıkama Günü': 'Salı' }], new Set(['34ABC123']), today);
    expect(r.errors).toEqual([{ row: 2, message: 'Bu plaka zaten kayıtlı: 34 ABC 123' }]);
  });
  it('geçersiz plaka', () => {
    const r = parseVehicleRows([{ Plaka: '99 X 1', 'Yıkama Günü': 'Salı' }], new Set(), today);
    expect(r.errors).toEqual([{ row: 2, message: 'Geçersiz plaka: 99 X 1' }]);
  });
  it('gün boşsa günü belirsiz araç olarak alınır', () => {
    const r = parseVehicleRows([{ Plaka: '34 ABC 123', Sahibi: 'A', 'Yıkama günü': '' }], new Set(), '2026-12-01');
    expect(r.errors).toEqual([]);
    expect(r.vehicles[0].washDays).toEqual([]);
  });
  it('yıkama günü sütunu artık kullanılmaz; okunamayan gün hata değildir', () => {
    const r = parseVehicleRows([{ Plaka: '34ABC123', 'Yıkama Günü': 'Ctesi' }], new Set(), today);
    expect(r.errors).toEqual([]);
    expect(r.vehicles[0].washDays).toEqual([]);
  });
  it('farklı başlık adlarını tanır: "Araç Plakası", " Kullanıcı İsmi", sıra sütunu yok sayılır', () => {
    const r = parseVehicleRows([{ 'Sıra': '1', 'Araç Plakası': '34FDL079', ' Kullanıcı İsmi': 'İKAME HAVUZ' }], new Set(), today);
    expect(r.errors).toEqual([]);
    expect(r.vehicles[0]).toMatchObject({ plateNorm: '34FDL079', plate: '34 FDL 079', ownerName: 'İKAME HAVUZ', washDays: [] });
  });
  it('tamamen boş satırları atlar', () => {
    expect(parseVehicleRows([{ Plaka: '', Sahibi: '' }], new Set(), today)).toEqual({ vehicles: [], errors: [] });
  });
});
