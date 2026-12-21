import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createStore } from './data/createStore';
import '@fontsource-variable/inter';
import './styles.css';
import { registerSW } from 'virtual:pwa-register';

// Yeni sürüm yayınlanınca uygulama kendini yeniler (iPhone ana ekran uygulaması dahil):
// açılışta, her öne gelişte ve saatte bir kontrol eder.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => { reg.update().catch(() => {}); };
    setInterval(check, 60 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  },
});

createStore().then((store) => {
  createRoot(document.getElementById('root')!).render(<StrictMode><App store={store} /></StrictMode>);
});
