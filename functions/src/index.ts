import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { runEndOfDay } from './endOfDay';
import { createUserCore, setRoleCore } from './users';
import { readPlateCore } from './readPlate';

initializeApp();
setGlobalOptions({ region: 'europe-west1' });

export const endOfDay = onSchedule({ schedule: 'every 15 minutes', timeZone: 'Europe/Istanbul' }, async () => {
  await runEndOfDay(getFirestore(), getMessaging(), new Date());
});

export const createUser = onCall((req) => createUserCore(getAuth(), getFirestore(), req.auth?.uid, req.data));
export const setRole = onCall((req) => setRoleCore(getFirestore(), req.auth?.uid, req.data));

let vision: import('@google-cloud/vision').ImageAnnotatorClient | null = null;
export const readPlate = onCall({ memory: '256MiB', timeoutSeconds: 30 }, async (req) => {
  return readPlateCore(getFirestore(), req.auth?.uid, req.data, async (image) => {
    if (!vision) {
      const { ImageAnnotatorClient } = await import('@google-cloud/vision');
      vision = new ImageAnnotatorClient();
    }
    const [res] = await vision.textDetection({ image: { content: image } });
    return res.fullTextAnnotation?.text ?? res.textAnnotations?.[0]?.description ?? '';
  });
});
