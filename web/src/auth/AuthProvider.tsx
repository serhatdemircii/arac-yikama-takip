import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useStore } from '../data/StoreContext';
import type { AppUser } from '../data/store';

interface AuthState { user: AppUser | null; loading: boolean; signOut(): Promise<void> }
const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const store = useStore();
  const [state, setState] = useState<{ user: AppUser | null; loading: boolean }>({ user: null, loading: true });
  useEffect(() => store.onAuth((user) => setState({ user, loading: false })), [store]);
  const uid = state.user?.uid;
  const admin = state.user?.role === 'admin';
  useEffect(() => {
    if (uid && admin) store.refreshPush?.(uid).catch(() => {});
  }, [store, uid, admin]);
  return <Ctx.Provider value={{ ...state, signOut: () => store.signOut() }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const a = useContext(Ctx);
  if (!a) throw new Error('AuthProvider eksik');
  return a;
}
