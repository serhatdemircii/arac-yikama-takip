// firestore.rules dosyasını Firebase'e yükler (hizmet hesabıyla, Firebase CLI olmadan).
// Kullanım: FIREBASE_SERVICE_ACCOUNT='<json>' node scripts/kurallar-yayinla.mjs
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getSecurityRules } from 'firebase-admin/security-rules';

let sa;
try { sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT ?? ''); } catch { console.error('FIREBASE_SERVICE_ACCOUNT geçersiz.'); process.exit(1); }
initializeApp({ credential: cert(sa), projectId: sa.project_id });
const source = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const ruleset = await getSecurityRules().releaseFirestoreRulesetFromSource(source);
console.log(`Güvenlik kuralları yayınlandı (${sa.project_id}, ${ruleset.name.split('/').pop()}).`);
