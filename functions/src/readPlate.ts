import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

/** ~1,5 MB görüntünün base64 uzunluğu */
export const MAX_IMAGE_BASE64 = Math.ceil((1.5 * 1024 * 1024 * 4) / 3);

export type Ocr = (image: Buffer) => Promise<string>;

/**
 * Fotoğraftaki yazıyı okur. Görüntü yalnızca bu istek süresince bellekte tutulur;
 * hiçbir yere kaydedilmez ve günlüğe yazılmaz.
 */
export async function readPlateCore(db: Firestore, callerUid: string | undefined, input: { image?: unknown }, ocr: Ocr) {
  if (!callerUid) throw new HttpsError('unauthenticated', 'Giriş yapmalısınız.');
  const member = await db.doc(`users/${callerUid}`).get();
  if (!member.exists) throw new HttpsError('permission-denied', 'Bu işlem için yetkiniz yok.');
  const image = input?.image;
  if (typeof image !== 'string' || image.length === 0) throw new HttpsError('invalid-argument', 'Fotoğraf eksik.');
  if (image.length > MAX_IMAGE_BASE64) throw new HttpsError('invalid-argument', 'Fotoğraf çok büyük.');
  const text = await ocr(Buffer.from(image, 'base64'));
  return { text };
}
