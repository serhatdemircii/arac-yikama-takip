import { useEffect, useState } from 'react';
import { istanbulDate } from '@ayt/shared';
import { useLocal, useStore, useVehicles } from '../data/StoreContext';
import { DayView } from './DayView';

export function Today() {
  const store = useStore();
  const [date, setDate] = useState(() => istanbulDate(store.now()));
  useEffect(() => {
    // ekran gece yarısını geçerse yeni güne geçer
    const tick = () => setDate(istanbulDate(store.now()));
    const t = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [store]);
  return <><BackupReminder /><DayView key={date} date={date} editable isToday /></>;
}

/** Tablet: veriler yalnız bu cihazda olduğu için haftalık yedek hatırlatması. */
function BackupReminder() {
  const store = useStore();
  const local = useLocal();
  const vehicles = useVehicles();
  if (!local || !vehicles?.length) return null;
  const days = local.lastBackupAt ? Math.floor((store.now().getTime() - new Date(local.lastBackupAt).getTime()) / 86_400_000) : null;
  if (days !== null && days < 7) return null;
  return (
    <p className="notice" role="status">
      {days === null ? 'Henüz yedek alınmadı.' : `Son yedek ${days} gün önce alındı.`} Veriler yalnız bu cihazda; yönetici Ayarlar → Yedek al ile yedek almalı.
    </p>
  );
}
