/** Android (Capacitor) cihaz işlevleri. Tarayıcıda çalışırken yerine tarayıcı karşılıkları kullanılır. */
import { localStoragePersist, type Persist } from '../data/localStore';

/** Verinin cihazda tutulduğu yer. Tablette uygulama klasöründe dosya; tarayıcıda localStorage. */
export async function devicePersist(): Promise<Persist> {
  return localStoragePersist();
}

/** Tablette dosyayı paylaş menüsüyle gönderir; tarayıcıda false döner (çağıran indirir). */
export async function shareFile(_name: string, _blob: Blob): Promise<boolean> {
  return false;
}
