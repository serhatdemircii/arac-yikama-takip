import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { DayInfo, Vehicle, Visit, Washer } from '@ayt/shared';
import type { DataStore, LocalState, Settings, WasherRef } from './store';

const Ctx = createContext<DataStore | null>(null);

export function StoreProvider({ store, children }: { store: DataStore; children: ReactNode }) {
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): DataStore {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider eksik');
  return s;
}

function useWatch<T>(subscribe: (cb: (v: T) => void) => () => void, initial: T, deps: unknown[]): T {
  const [value, setValue] = useState<T>(initial);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => subscribe(setValue), deps);
  return value;
}

export function useVehicles(): Vehicle[] | null {
  const s = useStore();
  return useWatch<Vehicle[] | null>((cb) => s.watchVehicles(cb), null, [s]);
}
export function useVisits(date: string): Visit[] | null {
  const s = useStore();
  return useWatch<Visit[] | null>((cb) => s.watchVisits(date, cb), null, [s, date]);
}
/** Günlük araç atama (plaka → personel); desteklenmiyorsa boş */
export function useAssignments(date: string): Map<string, WasherRef> {
  const s = useStore();
  return useWatch<Map<string, WasherRef>>((cb) => (s.watchAssignments ? s.watchAssignments(date, cb) : () => {}), new Map(), [s, date]);
}
export function useDay(date: string): DayInfo {
  const s = useStore();
  return useWatch<DayInfo>((cb) => s.watchDay(date, cb), { date, holiday: false }, [s, date]);
}
export function useSettings(): Settings | null {
  const s = useStore();
  return useWatch<Settings | null>((cb) => s.watchSettings(cb), null, [s]);
}
export function useWashers(): Washer[] {
  const s = useStore();
  return useWatch<Washer[]>((cb) => s.watchWashers(cb), [], [s]);
}
/** Yalnız tablet (yerel) sürümde: seçili yıkayan ve son yedek tarihi. Diğer sürümlerde null. */
export function useLocal(): LocalState | null {
  const s = useStore();
  return useWatch<LocalState | null>((cb) => (s.watchLocal ? s.watchLocal(cb) : () => {}), null, [s]);
}

/** Her aracın son km kaydı (yalnız tablet/demo; Firebase'de boş) */
export function useLogo(): string | null {
  const s = useStore();
  return useWatch<string | null>((cb) => (s.watchLogo ? s.watchLogo(cb) : () => {}), null, [s]);
}
export function useLastKms(): Map<string, number> {
  const s = useStore();
  return useWatch<Map<string, number>>((cb) => (s.watchLastKms ? s.watchLastKms(cb) : () => {}), new Map(), [s]);
}
