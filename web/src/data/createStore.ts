import type { DataStore } from './store';
import { createDemoStore } from './demoStore';
import { createFirebaseStore } from './firebaseStore';

/** Tablet (tek cihaz, internetsiz) derlemesi: VITE_LOCAL=1 */
export const IS_LOCAL = import.meta.env.VITE_LOCAL === '1';

export async function createStore(): Promise<DataStore> {
  const env = import.meta.env;
  if (IS_LOCAL) {
    const { createLocalStore } = await import('./localStore');
    const { devicePersist } = await import('../lib/native');
    return createLocalStore({ persist: await devicePersist() });
  }
  if (env.VITE_DEMO === '1' || !env.VITE_FIREBASE_API_KEY) return createDemoStore();
  return createFirebaseStore({
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  }, { emulators: env.VITE_USE_EMULATORS === '1', vapidKey: env.VITE_FIREBASE_VAPID_KEY });
}
