import { useRef } from 'react';
import { Icon } from './Icon';

/** Telefonun arka kamerasını açar (bilgisayarda dosya seçtirir). */
export function CameraButton({ onPhoto }: { onPhoto: (f: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept="image/*" capture="environment" aria-label="Plakayı çek" className="sr-only"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPhoto(f); }} />
      <button type="button" className="fab" onClick={() => ref.current?.click()}>
        <Icon name="camera" size={26} /><span>Çek</span>
      </button>
    </>
  );
}
