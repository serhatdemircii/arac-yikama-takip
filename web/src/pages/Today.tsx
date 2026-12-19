import { useEffect, useState } from 'react';
import { istanbulDate } from '@ayt/shared';
import { useStore } from '../data/StoreContext';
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
  return <DayView key={date} date={date} editable isToday />;
}
