import type { Persist } from '../data/localStore';

/** Dosya işlemleri (tablette Capacitor Filesystem; testte bellek). */
export interface MiniFs {
  read(path: string): Promise<string>;
  write(path: string, data: string): Promise<void>;
  remove(path: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
}

const MAIN = 'veri.json';
const TMP = 'veri.tmp';
const BAK = 'veri.bak';

const parses = (s: string) => { try { JSON.parse(s); return true; } catch { return false; } };
const tryRead = (fs: MiniFs, p: string) => fs.read(p).catch(() => null);

/**
 * Elektrik kesilse ya da uygulama yazarken kapansa bile verinin kaybolmaması için:
 * yeni veri önce geçici dosyaya yazılır, eski dosya yedeğe kopyalanır, sonra yeni dosya yerine konur.
 * Okurken sırayla ana, geçici ve yedek dosyalardan ilk sağlam olan kullanılır.
 */
export function filePersist(fs: MiniFs): Persist {
  return {
    async load() {
      const raws = [await tryRead(fs, MAIN), await tryRead(fs, TMP), await tryRead(fs, BAK)];
      return raws.find((r) => r !== null && parses(r)) ?? raws.find((r) => r !== null) ?? null;
    },
    async save(data) {
      await fs.write(TMP, data);
      const current = await tryRead(fs, MAIN);
      if (current !== null && parses(current)) {
        await fs.remove(BAK).catch(() => {});
        await fs.write(BAK, current);
      }
      await fs.remove(MAIN).catch(() => {});
      await fs.rename(TMP, MAIN);
    },
    async quarantine(raw, now) {
      const ts = now.toISOString().replace(/\D/g, '').slice(0, 14);
      await fs.write(`veri-bozuk-${ts}.json`, raw);
    },
  };
}
