// Uçtan uca duman testi: emülatör + derlenmiş web uygulaması + gerçek tarayıcı.
// npm run test:e2e ile çalıştırılır (emülatörleri ve önizleme sunucusunu kendisi başlatır).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { seed } from './seed.mjs';
import { runEndOfDay } from '../functions/lib/testable.js';

const BASE = 'http://127.0.0.1:4173';
const preview = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort', '--host', '127.0.0.1'], { cwd: 'web', stdio: 'ignore' });
const fail = (e) => { console.error(e); preview.kill(); process.exit(1); };

try {
  const { today, db } = await seed();
  for (let i = 0; i < 50; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  const browser = await chromium.launch();

  // Personel: giriş, 3 aracı işaretle
  const staff = await browser.newPage();
  await staff.goto(`${BASE}/giris`);
  await staff.getByLabel('Telefon numarası').fill('personel@ornek.com');
  await staff.getByLabel('Şifre').fill('gizli123');
  await staff.getByRole('button', { name: 'Giriş yap' }).click();
  await staff.getByText('0 / 100 yıkandı').waitFor();
  for (const p of ['34te100', '34 TE 101', '34-te-102']) {
    await staff.getByLabel('Plaka yazın').fill(p);
    await staff.getByLabel('Plaka yazın').press('Enter');
    const check = staff.getByRole('dialog', { name: 'Yıkama kontrolü' });
    for (const box of await check.getByRole('checkbox').all()) await box.check();
    await check.getByLabel('Kilometre').fill('85400');
    // zorunlu yıkama fotoğrafı (gerçek tarayıcıda küçültülür)
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await check.getByLabel('Yıkanmış aracın fotoğrafını çek').setInputFiles({ name: 'arac.png', mimeType: 'image/png', buffer: png });
    await check.getByAltText('Yıkanmış araç').waitFor();
    await check.getByRole('button', { name: 'Yıkamayı tamamla' }).click();
    await check.waitFor({ state: 'detached' });
  }
  await staff.getByText('Bu hafta 3 / 100 yıkandı').waitFor();
  assert.equal(await staff.getByRole('link', { name: 'Raporlar' }).count(), 0, 'personel Raporlar sekmesini görmemeli');
  console.log('✓ personel 3 aracı işaretledi');

  // Yetkili: raporlarda bugün
  const admin = await (await browser.newContext()).newPage();
  await admin.goto(`${BASE}/giris`);
  await admin.getByLabel('Telefon numarası').fill('yetkili@ornek.com');
  await admin.getByLabel('Şifre').fill('gizli123');
  await admin.getByRole('button', { name: 'Giriş yap' }).click();
  await admin.getByRole('link', { name: 'Raporlar' }).click();
  await admin.getByText('Haftalık yıkanma oranı').waitFor();
  await admin.getByRole('button', { name: 'Günlük' }).click();
  const row = admin.getByRole('row').filter({ has: admin.getByRole('link') }).first();
  assert.match(await row.innerText(), /3\s+3\/100\s+97/);
  console.log('✓ yetkili raporda bugün 3 yıkama, hafta 3/100, 97 kalan gördü');

  // Gün sonu: özet ve bildirim
  await db.doc('settings/app').set({ notifyTime: '00:00' });
  await db.doc('users/admin1').update({ fcmTokens: ['tok'] });
  const sent = [];
  const result = await runEndOfDay(db, { sendEachForMulticast: async (m) => { sent.push(m); return { responses: m.tokens.map(() => ({ success: true })) }; } }, new Date());
  assert.equal(result, 'sent');
  const day = (await db.doc(`days/${today}`).get()).data();
  assert.equal(day.summary.missing.length, 97);
  assert.equal(sent[0].notification.body, 'Bu hafta 3/100 araç yıkandı, 97 araç kaldı. Bugün 3 araç yıkandı.');
  console.log('✓ gün sonu: 97 yıkanmayan, bildirim metni doğru');

  await browser.close();
  preview.kill();
  process.exit(0);
} catch (e) { fail(e); }
