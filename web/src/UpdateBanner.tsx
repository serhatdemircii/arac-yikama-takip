import { useEffect, useState } from 'react';
import type { UpdateInfo } from './lib/appUpdate';

/** "Yeni sürüm var" şeridi: açılışta ve uygulamaya her dönüşte kontrol eder */
export function UpdateBanner({ check, open, onResume }: {
  check: () => Promise<UpdateInfo | null>;
  open: (url: string) => void;
  /** uygulama öne geldiğinde çağrılacak işlevi kaydeder; kaydı silen işlevi döner */
  onResume?: (cb: () => void) => () => void;
}) {
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [hidden, setHidden] = useState(false);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    let live = true;
    const run = () => { check().then((u) => { if (live) setUpdate(u); }).catch(() => {}); };
    run();
    const off = onResume?.(run);
    return () => { live = false; off?.(); };
  }, [check, onResume]);
  if (!update || hidden) return null;
  return (
    <div className="update-banner" role="status">
      <div className="update-text">
        <strong>Yeni sürüm var ({update.name})</strong>
        {started && <span>İnen dosyaya dokunup Yükle deyin; kayıtlarınız korunur.</span>}
      </div>
      <button className="btn small primary" onClick={() => { open(update.url); setStarted(true); }}>Güncelle</button>
      {!started && <button className="btn small" onClick={() => setHidden(true)}>Sonra</button>}
    </div>
  );
}
