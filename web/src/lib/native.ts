/** Android (Capacitor) cihaz işlevleri. Tarayıcıda çalışırken tarayıcı karşılıkları kullanılır. */
import { Capacitor } from '@capacitor/core';
import { NOTIFY_TITLE, planEndOfDay } from '@ayt/shared';
import type { Vehicle, Visit } from '@ayt/shared';
import { localStoragePersist, type Persist } from '../data/localStore';
import { filePersist } from './filePersist';
import { holdLock, lockOnHide, releaseLock } from './lockHold';
import type { Settings } from '../data/store';

export const isNative = (): boolean => Capacitor.isNativePlatform();


/** Verinin cihazda tutulduğu yer: tablette uygulamanın kendi klasöründe bir dosya; tarayıcıda localStorage. */
export async function devicePersist(): Promise<Persist> {
  if (!isNative()) return localStoragePersist();
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
  const at = { directory: Directory.Data };
  return filePersist({
    async read(path) {
      const r = await Filesystem.readFile({ path, ...at, encoding: Encoding.UTF8 });
      return typeof r.data === 'string' ? r.data : await r.data.text();
    },
    async write(path, data) { await Filesystem.writeFile({ path, ...at, encoding: Encoding.UTF8, data }); },
    async remove(path) { await Filesystem.deleteFile({ path, ...at }); },
    async rename(from, to) { await Filesystem.rename({ from, to, directory: Directory.Data, toDirectory: Directory.Data }); },
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Tablette dosyayı paylaş menüsüyle gönderir (WhatsApp, e-posta, Drive…); tarayıcıda false döner. */
export async function shareFile(name: string, blob: Blob): Promise<boolean> {
  if (!isNative()) return false;
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');
  const { uri } = await Filesystem.writeFile({ path: name, directory: Directory.Cache, data: await blobToBase64(blob) });
  try {
    holdLock(); // paylaş menüsü açılırken kilitlenmesin
    await Share.share({ title: name, files: [uri] });
  } catch (e) {
    if (!/cancel/i.test(String((e as Error)?.message ?? e))) throw e; // kullanıcı paylaşmaktan vazgeçti
  }
  return true;
}

export interface NotifyApi {
  pending(): Promise<number[]>;
  cancel(ids: number[]): Promise<void>;
  schedule(ns: { id: number; at: Date; body: string; url: string }[]): Promise<void>;
}

/** Gün sonu bildirim planını cihazdaki zamanlanmış bildirimlerle eşitler. */
export async function syncEndOfDay(
  data: { vehicles: Vehicle[]; visits: Visit[]; holidays: string[]; settings: Settings },
  now: Date, api: NotifyApi, days = 7,
): Promise<void> {
  const plan = planEndOfDay({ vehicles: data.vehicles, visits: data.visits, holidays: data.holidays, notifyTime: data.settings.notifyTime, now, days });
  const pending = await api.pending();
  if (pending.length) await api.cancel(pending);
  if (plan.length) await api.schedule(plan.map((p) => ({ id: p.id, at: p.at, body: p.body, url: `/gun/${p.date}` })));
}

async function deviceNotifyApi(): Promise<NotifyApi> {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  return {
    async pending() { return (await LocalNotifications.getPending()).notifications.map((n) => n.id); },
    async cancel(ids) { await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) }); },
    async schedule(ns) {
      await LocalNotifications.schedule({
        notifications: ns.map((n) => ({
          id: n.id, title: NOTIFY_TITLE, body: n.body, schedule: { at: n.at, allowWhileIdle: true }, extra: { url: n.url },
        })),
      });
    },
  };
}

/**
 * Tablette uygulama açılınca çağrılır: bildirim izni, veriler değiştikçe bildirim planı,
 * bildirime dokununca ilgili gün, Android geri tuşu ve arka plana geçince yönetici kilidi.
 */
export async function startDevice(opts: {
  snapshot: () => { vehicles: Vehicle[]; visits: Visit[]; holidays: string[]; settings: Settings };
  subscribe: (onChange: () => void) => () => void;
  now: () => Date;
  navigate: (path: string) => void;
  lock: () => void;
}): Promise<() => void> {
  if (!isNative()) return () => {};
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const { App } = await import('@capacitor/app');
  const api = await deviceNotifyApi();
  const perm = await LocalNotifications.checkPermissions();
  if (perm.display !== 'granted') await LocalNotifications.requestPermissions().catch(() => {});

  let timer: ReturnType<typeof setTimeout> | undefined;
  const sync = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { syncEndOfDay(opts.snapshot(), opts.now(), api).catch((e) => console.error('Bildirim planlanamadı', e)); }, 800);
  };
  const unsub = opts.subscribe(sync);
  const tap = await LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
    const url = (e.notification.extra as { url?: string } | undefined)?.url;
    if (url?.startsWith('/')) opts.navigate(url);
  });
  const back = await App.addListener('backButton', ({ canGoBack }) => { if (canGoBack) window.history.back(); else App.exitApp(); });
  const pause = await App.addListener('pause', () => lockOnHide(opts.lock));
  const resume = await App.addListener('resume', () => { releaseLock(); sync(); }); // gün değişmiş olabilir
  return () => { clearTimeout(timer); unsub(); tap.remove(); back.remove(); pause.remove(); resume.remove(); };
}
