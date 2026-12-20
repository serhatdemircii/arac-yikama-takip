/** Telefon uygulamasında (Android) gün sonu bildirimleri: FCM kaydı ve bildirime dokunma. */

type Listener = { remove(): Promise<void> };
export interface PushApi {
  checkPermissions(): Promise<{ receive: string }>;
  requestPermissions(): Promise<{ receive: string }>;
  register(): Promise<void>;
  addListener(event: 'registration', cb: (t: { value: string }) => void): Promise<Listener>;
  addListener(event: 'registrationError', cb: (e: { error: string }) => void): Promise<Listener>;
  addListener(event: 'pushNotificationActionPerformed', cb: (a: { notification: { data?: Record<string, unknown> } }) => void): Promise<Listener>;
}

/** İzin ister, kaydolur, jetonu kaydeder; bildirime dokununca uygulama içindeki adrese gider. Durdurma işlevi döner. */
export async function startPush(opts: { api: PushApi; saveToken: (t: string) => Promise<void>; navigate: (url: string) => void }): Promise<() => void> {
  const { api } = opts;
  const subs = await Promise.all([
    api.addListener('registration', (t) => { opts.saveToken(t.value).catch((e) => console.error('Bildirim jetonu kaydedilemedi', e)); }),
    api.addListener('registrationError', (e) => console.error('Bildirim kaydı başarısız', e.error)),
    api.addListener('pushNotificationActionPerformed', (a) => {
      const url = a.notification.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) opts.navigate(url);
    }),
  ]);
  let perm = (await api.checkPermissions()).receive;
  if (perm === 'prompt' || perm === 'prompt-with-rationale') perm = (await api.requestPermissions()).receive;
  if (perm === 'granted') await api.register();
  return () => { subs.forEach((s) => s.remove()); };
}

export async function devicePushApi(): Promise<PushApi> {
  const { PushNotifications } = await import('@capacitor/push-notifications');
  return PushNotifications as unknown as PushApi;
}
