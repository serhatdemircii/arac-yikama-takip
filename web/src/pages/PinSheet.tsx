import { useState, type FormEvent } from 'react';
import { useStore } from '../data/StoreContext';
import { Modal } from '../Modal';

export function PinSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await store.unlock!(pin)) return onClose();
    setError('PIN yanlış.');
    setPin('');
  }
  return (
    <Modal title="Yönetici PIN" onClose={onClose}>
      <form onSubmit={submit}>
        <label>PIN
          <input type="password" inputMode="numeric" autoComplete="off" maxLength={4} autoFocus value={pin} onChange={(e) => setPin(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block big">Aç</button>
      </form>
    </Modal>
  );
}
