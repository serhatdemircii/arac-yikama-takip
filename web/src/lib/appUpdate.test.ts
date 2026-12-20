import { describe, expect, it } from 'vitest';
import { checkUpdate } from './appUpdate';

const remote = (v: unknown) => async () => v;

describe('uygulama içi güncelleme', () => {
  it('sunucudaki sürüm daha yeniyse güncellemeyi döner', async () => {
    const u = await checkUpdate({ installedCode: 100, fetchInfo: remote({ versionCode: 120, versionName: '2026.12.21-0900', url: 'https://x.web.app/apk/YikamaTakip.apk?v=120' }) });
    expect(u).toEqual({ name: '2026.12.21-0900', url: 'https://x.web.app/apk/YikamaTakip.apk?v=120' });
  });
  it('aynı ya da eski sürümde bir şey göstermez', async () => {
    expect(await checkUpdate({ installedCode: 120, fetchInfo: remote({ versionCode: 120, versionName: 'a', url: 'https://x/a.apk' }) })).toBeNull();
    expect(await checkUpdate({ installedCode: 130, fetchInfo: remote({ versionCode: 120, versionName: 'a', url: 'https://x/a.apk' }) })).toBeNull();
  });
  it('internet yoksa ya da bilgi bozuksa sessiz kalır', async () => {
    expect(await checkUpdate({ installedCode: 1, fetchInfo: async () => { throw new Error('ağ'); } })).toBeNull();
    expect(await checkUpdate({ installedCode: 1, fetchInfo: remote({ versionCode: 'x' }) })).toBeNull();
    expect(await checkUpdate({ installedCode: 1, fetchInfo: remote({ versionCode: 5, versionName: 'a', url: 'javascript:alert(1)' }) })).toBeNull();
  });
});
