import { describe, expect, it } from 'vitest';
import { filePersist, type MiniFs } from './filePersist';

function memFs(files: Record<string, string> = {}) {
  const fs: MiniFs & { files: Record<string, string>; failOn?: string } = {
    files,
    async read(p) { if (!(p in fs.files)) throw new Error('yok'); return fs.files[p]; },
    async write(p, d) { if (fs.failOn === `write:${p}`) throw new Error('disk dolu'); fs.files[p] = d; },
    async remove(p) { delete fs.files[p]; },
    async rename(a, b) { if (fs.failOn === `rename:${a}`) throw new Error('kesildi'); fs.files[b] = fs.files[a]; delete fs.files[a]; },
  };
  return fs;
}
const ok = (n: number) => JSON.stringify({ n });

describe('veri dosyasının güvenli yazılması', () => {
  it('yazar ve geri okur; önceki sürüm yedek dosyada kalır', async () => {
    const fs = memFs();
    const p = filePersist(fs);
    await p.save(ok(1));
    await p.save(ok(2));
    expect(await p.load()).toBe(ok(2));
    expect(fs.files['veri.bak']).toBe(ok(1));
    expect(fs.files['veri.tmp']).toBeUndefined();
  });

  it('yazma yarıda kesilirse (yeni dosya yerine konamadan) önceki ya da yeni tam dosya okunur', async () => {
    const fs = memFs();
    const p = filePersist(fs);
    await p.save(ok(1));
    fs.failOn = 'rename:veri.tmp';
    await expect(p.save(ok(2))).rejects.toThrow();
    const back = await p.load();
    expect([ok(1), ok(2)]).toContain(back);
  });

  it('ana dosya bozuksa yedekten okur', async () => {
    const fs = memFs({ 'veri.json': '{"n": 2', 'veri.bak': ok(1) });
    expect(await filePersist(fs).load()).toBe(ok(1));
  });

  it('hiç dosya yoksa null (ilk açılış)', async () => {
    expect(await filePersist(memFs()).load()).toBeNull();
  });

  it('hepsi bozuksa bozuk metni döndürür (silinmesin diye üst katman saklar)', async () => {
    const fs = memFs({ 'veri.json': '{"n": 2' });
    expect(await filePersist(fs).load()).toBe('{"n": 2');
  });

  it('bozuk metin ayrı bir dosyaya saklanır', async () => {
    const fs = memFs();
    await filePersist(fs).quarantine!('{"n": 2', new Date('2026-12-22T10:00:00Z'));
    expect(fs.files['veri-bozuk-20261222100000.json']).toBe('{"n": 2');
  });
});
