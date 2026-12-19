import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import type { Role } from '../../shared/src/types';

const ROLES: Role[] = ['staff', 'admin'];

async function requireAdmin(db: Firestore, callerUid: string | undefined) {
  if (!callerUid) throw new HttpsError('unauthenticated', 'Giriş yapmalısınız.');
  const me = (await db.doc(`users/${callerUid}`).get()).data();
  if (me?.role !== 'admin') throw new HttpsError('permission-denied', 'Bu işlem için yetkili olmalısınız.');
}

export interface CreateUserInput { email: string; password: string; name: string; role: Role }

export async function createUserCore(auth: Auth, db: Firestore, callerUid: string | undefined, input: CreateUserInput) {
  await requireAdmin(db, callerUid);
  if (!ROLES.includes(input.role)) throw new HttpsError('invalid-argument', 'Geçersiz rol.');
  if (!input.name?.trim()) throw new HttpsError('invalid-argument', 'Ad gerekli.');
  try {
    const user = await auth.createUser({ email: input.email, password: input.password, displayName: input.name });
    const batch = db.batch();
    batch.set(db.doc(`users/${user.uid}`), { name: input.name.trim(), role: input.role, fcmTokens: [] });
    batch.set(db.doc(`washers/${user.uid}`), { name: input.name.trim(), active: true });
    await batch.commit();
    return { uid: user.uid };
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code.includes('email-already-exists')) throw new HttpsError('already-exists', 'Bu e-posta zaten kayıtlı.');
    if (code.includes('invalid-password')) throw new HttpsError('invalid-argument', 'Şifre en az 6 karakter olmalı.');
    if (code.includes('invalid-email')) throw new HttpsError('invalid-argument', 'E-posta geçersiz.');
    throw e;
  }
}

export async function setRoleCore(db: Firestore, callerUid: string | undefined, input: { uid: string; role: Role }) {
  await requireAdmin(db, callerUid);
  if (!ROLES.includes(input.role)) throw new HttpsError('invalid-argument', 'Geçersiz rol.');
  await db.doc(`users/${input.uid}`).update({ role: input.role });
  return {};
}
