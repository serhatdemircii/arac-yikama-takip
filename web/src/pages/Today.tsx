import { istanbulDate } from '@ayt/shared';
import { useStore } from '../data/StoreContext';
import { DayView } from './DayView';

export function Today() {
  const store = useStore();
  return <DayView date={istanbulDate(store.now())} editable isToday />;
}
