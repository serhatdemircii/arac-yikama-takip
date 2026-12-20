import { beforeEach, describe, expect, it } from 'vitest';
import { runPhotoCleanup } from '../src/photoCleanup';
import { clearAll, db } from './helpers';

const now = new Date('2026-12-22T10:00:00+03:00');
const foto = (date: string) => db.doc(`fotolar/${date}_34A11`).set({ data: 'x', date, dayKey: Number(date.replaceAll('-', '')), plateNorm: '34A11', by: 'u' });

beforeEach(clearAll);

describe('runPhotoCleanup', () => {
  it('varsayılan 90 günden eski fotoğrafları siler, yenileri bırakır', async () => {
    await foto('2026-09-22'); // 91 gün önce
    await foto('2026-09-23'); // 90 gün önce
    await foto('2026-12-22');
    expect(await runPhotoCleanup(db, now)).toEqual({ deleted: 1 });
    expect((await db.collection('fotolar').get()).docs.map((d) => d.id).sort()).toEqual(['2026-09-23_34A11', '2026-12-22_34A11']);
  });
  it('ayarlardaki saklama süresini kullanır', async () => {
    await db.doc('settings/app').set({ photoRetentionDays: 7 });
    await foto('2026-12-14');
    await foto('2026-12-15');
    expect(await runPhotoCleanup(db, now)).toEqual({ deleted: 1 });
  });
});
