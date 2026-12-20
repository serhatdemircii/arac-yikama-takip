import { describe, expect, it } from 'vitest';
import { otsuThreshold, readWithPasses } from './ocrPasses';

describe('çok denemeli okuma', () => {
  it('kabul edilen ilk sonuçta durur', async () => {
    const ran: number[] = [];
    const pass = (i: number, text: string) => async () => { ran.push(i); return text; };
    const text = await readWithPasses([pass(1, ''), pass(2, '34 CVE\n336'), pass(3, 'x')], (t) => t.includes('CVE'));
    expect(text).toBe('34 CVE\n336');
    expect(ran).toEqual([1, 2]);
  });

  it('hiçbiri kabul edilmezse tüm metinleri birleştirir; hata veren deneme atlanır', async () => {
    const text = await readWithPasses([async () => 'ODO', async () => { throw new Error('x'); }, async () => '85400'], () => false);
    expect(text).toBe('ODO\n85400');
  });

  it('hepsi hata verirse hatayı iletir', async () => {
    await expect(readWithPasses([async () => { throw new Error('yüklenemedi'); }], () => false)).rejects.toThrow('yüklenemedi');
  });
});

describe('siyah-beyaz eşiği (Otsu)', () => {
  it('iki tonlu görüntüde iki ton arasında bir eşik bulur', () => {
    const px = new Uint8Array([...Array(50).fill(30), ...Array(50).fill(220)]);
    const t = otsuThreshold(px);
    expect(t).toBeGreaterThanOrEqual(30);
    expect(t).toBeLessThan(220);
  });
});
