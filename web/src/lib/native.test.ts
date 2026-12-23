import { describe, expect, it } from 'vitest';
import type { Vehicle } from '@ayt/shared';
import { syncEndOfDay, type NotifyApi } from './native';
import { saveFile } from './saveFile';

const car: Vehicle = {
  plateNorm: '34ABC123', plate: '34 ABC 123', ownerName: 'A', ownerPhone: '', note: '',
  washDays: [2, 3], active: true, createdDate: '2026-12-01', deactivatedDate: null,
};

function fakeApi(pending: number[]) {
  const calls: { cancelled: number[]; scheduled: { id: number; body: string; url: string }[] } = { cancelled: [], scheduled: [] };
  const api: NotifyApi = {
    async pending() { return pending; },
    async cancel(ids) { calls.cancelled.push(...ids); },
    async schedule(ns) { calls.scheduled.push(...ns.map((n) => ({ id: n.id, body: n.body, url: n.url }))); },
  };
  return { api, calls };
}

describe('gün sonu bildirimlerini cihazla eşitleme', () => {
  it('eski planı iptal eder, yenisini gün sayfası bağlantısıyla kurar', async () => {
    const { api, calls } = fakeApi([20261201]);
    await syncEndOfDay({ vehicles: [car], visits: [], holidays: [], settings: { notifyTime: '18:00', checklist: [] } }, new Date('2026-12-22T10:00:00+03:00'), api, 2);
    expect(calls.cancelled).toEqual([20261201]);
    expect(calls.scheduled).toEqual([
      { id: 20261222, body: 'Bu hafta 0/1 araç yıkandı, 1 araç kaldı. Bugün 0 araç yıkandı.', url: '/gun/2026-12-22' },
      { id: 20261223, body: 'Bu hafta 0/1 araç yıkandı, 1 araç kaldı. Bugün 0 araç yıkandı.', url: '/gun/2026-12-23' },
    ]);
  });
  it('planlanacak bildirim yoksa hiçbir şey kurmaz', async () => {
    const { api, calls } = fakeApi([]);
    await syncEndOfDay({ vehicles: [], visits: [], holidays: [], settings: { notifyTime: '18:00', checklist: [] } }, new Date('2026-12-22T10:00:00+03:00'), api, 2);
    expect(calls.scheduled).toEqual([]);
  });
});

describe('dosya kaydetme', () => {
  it('tarayıcıda indirme bağlantısıyla verir', async () => {
    const clicks: string[] = [];
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { clicks.push(this.download); };
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => {};
    try { await saveFile('yedek.json', new Blob(['{}'])); } finally { HTMLAnchorElement.prototype.click = orig; }
    expect(clicks).toEqual(['yedek.json']);
  });
});
