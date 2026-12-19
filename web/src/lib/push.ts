import type { FirebaseApp } from 'firebase/app';
import type { PushSupport } from '../data/store';

interface Env {
  hasNotification: boolean; hasServiceWorker: boolean; hasPushManager: boolean;
  permission: NotificationPermission | 'default'; isIos: boolean; isStandalone: boolean;
}

export function readEnv(): Env {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    hasNotification: typeof Notification !== 'undefined',
    hasServiceWorker: 'serviceWorker' in navigator,
    hasPushManager: typeof window !== 'undefined' && 'PushManager' in window,
    permission: typeof Notification !== 'undefined' ? Notification.permission : 'default',
    isIos: /iPad|iPhone|iPod/.test(navigator.userAgent),
    isStandalone: nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true,
  };
}

export function pushSupport(env: Env = readEnv()): PushSupport {
  if (env.isIos && !env.isStandalone) return 'needs_install';
  if (!env.hasNotification || !env.hasServiceWorker || !env.hasPushManager) return 'unsupported';
  if (env.permission === 'denied') return 'denied';
  return 'ok';
}

export const PUSH_MESSAGES: Record<PushSupport, string> = {
  ok: 'Bu cihaz bildirim alabilir.',
  needs_install: "iPhone'da bildirim için önce Paylaş → Ana Ekrana Ekle ile uygulamayı kurun.",
  unsupported: 'Bu tarayıcı bildirim desteklemiyor.',
  denied: 'Bildirim izni reddedilmiş. Tarayıcı ayarlarından bu site için bildirimlere izin verin.',
};

const TOKEN_KEY = 'ayt-fcm-token';
export function savedToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function rememberToken(t: string | null) {
  try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch { /* yok say */ }
}

export async function enableFcmPush(app: FirebaseApp, vapidKey?: string, ask = true): Promise<string> {
  const status = pushSupport();
  if (status !== 'ok') throw new Error(PUSH_MESSAGES[status]);
  const perm = ask ? await Notification.requestPermission() : Notification.permission;
  if (perm !== 'granted') throw new Error('Bildirim izni verilmedi.');
  const { getMessaging, getToken } = await import('firebase/messaging');
  const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}firebase-messaging-sw.js`, { scope: `${import.meta.env.BASE_URL}fcm/` });
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw new Error('Bildirim jetonu alınamadı.');
  rememberToken(token);
  return token;
}
