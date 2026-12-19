import { addDays, weekdayOf } from '@ayt/shared';

export type Preset = 'thisWeek' | 'lastWeek' | 'thisMonth' | 'lastMonth';
export const PRESET_LABELS: Record<Preset, string> = {
  thisWeek: 'Bu hafta', lastWeek: 'Geçen hafta', thisMonth: 'Bu ay', lastMonth: 'Geçen ay',
};

function monday(date: string): string {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}

export function rangePreset(p: Preset, today: string): { from: string; to: string } {
  switch (p) {
    case 'thisWeek': return { from: monday(today), to: today };
    case 'lastWeek': { const m = addDays(monday(today), -7); return { from: m, to: addDays(m, 6) }; }
    case 'thisMonth': return { from: `${today.slice(0, 7)}-01`, to: today };
    case 'lastMonth': {
      const end = addDays(`${today.slice(0, 7)}-01`, -1);
      return { from: `${end.slice(0, 7)}-01`, to: end };
    }
  }
}
