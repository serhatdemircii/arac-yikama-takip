// Uygulama içi güncelleme: açılışta Firebase Hosting'deki surum.json'a bakılır;
// daha yeni sürüm varsa ekranda "Güncelle" düğmesi çıkar (APK telefonun tarayıcısıyla iner).
export interface UpdateInfo { name: string; url: string }

export async function checkUpdate({ installedCode, fetchInfo }: { installedCode: number; fetchInfo: () => Promise<unknown> }): Promise<UpdateInfo | null> {
  try {
    const r = (await fetchInfo()) as { versionCode?: unknown; versionName?: unknown; url?: unknown };
    if (typeof r?.versionCode !== 'number' || typeof r.versionName !== 'string' || typeof r.url !== 'string') return null;
    if (!r.url.startsWith('https://') || r.versionCode <= installedCode) return null;
    return { name: r.versionName, url: r.url };
  } catch {
    return null;
  }
}

/** Telefonda kurulu sürümle sunucudakini karşılaştırır (yalnız Android uygulamasında) */
export async function checkDeviceUpdate(projectId: string): Promise<UpdateInfo | null> {
  const { App } = await import('@capacitor/app');
  const installedCode = Number((await App.getInfo()).build);
  if (!Number.isFinite(installedCode)) return null;
  return checkUpdate({
    installedCode,
    fetchInfo: async () => (await fetch(`https://${projectId}.web.app/apk/surum.json`, { cache: 'no-store' })).json(),
  });
}
