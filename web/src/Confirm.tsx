import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

type Ask = (message: string) => Promise<boolean>;
const Ctx = createContext<Ask | null>(null);

/** Tarayıcının confirm() penceresi yerine uygulama içi onay (gömülü sayfalarda confirm() engellenir). */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const resolver = useRef<(v: boolean) => void>(() => {});
  const ask = useCallback<Ask>((m) => new Promise((resolve) => { resolver.current = resolve; setMessage(m); }), []);
  const done = (v: boolean) => { resolver.current(v); setMessage(null); };
  return (
    <Ctx.Provider value={ask}>
      {children}
      {message !== null && (
        <div className="modal-bg" onClick={() => done(false)}>
          <div className="modal" role="alertdialog" aria-label="Onay" onClick={(e) => e.stopPropagation()}>
            <p style={{ fontSize: 17, margin: '4px 0 16px' }}>{message}</p>
            <div className="row">
              <button className="btn" style={{ flex: 1 }} onClick={() => done(false)}>Vazgeç</button>
              <button className="btn primary" style={{ flex: 1 }} onClick={() => done(true)}>Evet</button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useConfirm(): Ask {
  const ask = useContext(Ctx);
  return ask ?? (async (m: string) => window.confirm(m));
}
