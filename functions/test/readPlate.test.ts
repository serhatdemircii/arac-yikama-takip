import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readPlateCore, MAX_IMAGE_BASE64 } from '../src/readPlate';
import { clearAll, db } from './helpers';

const COLLS = ['vehicles', 'visits', 'days', 'users', 'settings', 'audit', 'washers'];
async function counts() {
  return Promise.all(COLLS.map(async (c) => (await db.collection(c).get()).size));
}

beforeEach(async () => {
  await clearAll();
  await db.doc('users/staff1').set({ name: 'P', role: 'staff', fcmTokens: [] });
});

describe('readPlateCore', () => {
  it('üye olmayanı reddeder, okuyucuyu çağırmaz', async () => {
    const ocr = vi.fn(async () => 'x');
    await expect(readPlateCore(db, 'stranger', { image: 'aGVsbG8=' }, ocr)).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(readPlateCore(db, undefined, { image: 'aGVsbG8=' }, ocr)).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(ocr).not.toHaveBeenCalled();
  });
  it('çok büyük ya da boş görüntüyü reddeder', async () => {
    const ocr = vi.fn(async () => 'x');
    await expect(readPlateCore(db, 'staff1', { image: 'A'.repeat(MAX_IMAGE_BASE64 + 4) }, ocr)).rejects.toMatchObject({ code: 'invalid-argument' });
    await expect(readPlateCore(db, 'staff1', { image: '' }, ocr)).rejects.toMatchObject({ code: 'invalid-argument' });
    expect(ocr).not.toHaveBeenCalled();
  });
  it('okunan metni döndürür ve hiçbir şey kaydetmez', async () => {
    const before = await counts();
    const ocr = vi.fn(async (b: Buffer) => `len=${b.length}`);
    expect(await readPlateCore(db, 'staff1', { image: 'aGVsbG8=' }, ocr)).toEqual({ text: 'len=5' });
    expect(await counts()).toEqual(before);
  });
});
