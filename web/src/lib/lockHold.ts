/**
 * Dosya seçici ya da paylaş menüsü açılınca Android uygulamayı "arka plana geçti" sayar.
 * Bu sırada yönetici kilidinin kapanmaması için kısa süreli bir izin tutulur;
 * uygulamaya dönülünce (görünür olunca) izin kalkar.
 */
const MAX_HOLD_MS = 10 * 60_000; // unutulursa en fazla 10 dakika
let heldUntil = 0;

export function holdLock(): void { heldUntil = Date.now() + MAX_HOLD_MS; }
export function releaseLock(): void { heldUntil = 0; }
export function isLockHeld(): boolean { return Date.now() < heldUntil; }

/** Arka plana geçişte çağrılır: izin yoksa kilitler. */
export function lockOnHide(lock: (() => void) | undefined): void {
  if (!isLockHeld()) lock?.();
}
