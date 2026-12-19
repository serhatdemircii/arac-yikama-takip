import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { runEndOfDay } from './endOfDay';
import { createUserCore, setRoleCore } from './users';

initializeApp();
setGlobalOptions({ region: 'europe-west1' });

export const endOfDay = onSchedule({ schedule: 'every 15 minutes', timeZone: 'Europe/Istanbul' }, async () => {
  await runEndOfDay(getFirestore(), getMessaging(), new Date());
});

export const createUser = onCall((req) => createUserCore(getAuth(), getFirestore(), req.auth?.uid, req.data));
export const setRole = onCall((req) => setRoleCore(getFirestore(), req.auth?.uid, req.data));
