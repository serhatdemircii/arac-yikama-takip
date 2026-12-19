import { Link, useParams } from 'react-router-dom';
import { istanbulDate } from '@ayt/shared';
import { useAuth } from '../auth/AuthProvider';
import { useStore } from '../data/StoreContext';
import { Icon } from '../Icon';
import { DayView } from './DayView';

export function DayDetail() {
  const { date = '' } = useParams();
  const store = useStore();
  const { user } = useAuth();
  const today = istanbulDate(store.now());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return <p className="notice">Geçersiz tarih.</p>;
  const isToday = date === today;
  return (
    <div>
      <Link to={user?.role === 'admin' ? '/raporlar' : '/'} className="row no-print" style={{ color: 'var(--blue)', textDecoration: 'none', marginBottom: 8 }}>
        <Icon name="back" size={18} /> Geri
      </Link>
      <DayView date={date} isToday={isToday} editable={(isToday || user?.role === 'admin') && date <= today} />
    </div>
  );
}
