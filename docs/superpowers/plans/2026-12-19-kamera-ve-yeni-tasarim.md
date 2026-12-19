# Kamerayla plaka okuma ve yeni tasarım — Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Hedef:** Personel plakayı telefonla çekip onaylayarak aracı "geldi" işaretler; uygulama modern bir görünüme geçer.

**Mimari:** Metinden plaka çıkarma ve araç eşleştirme `shared/` içinde saf ve testli. Görüntüden metin: gerçek uygulamada `readPlate` Cloud Function (Google Cloud Vision, görüntü saklanmaz), demoda tarayıcıda Tesseract.js. Arayüz `DataStore.readPlate(image: Blob): Promise<string>` üzerinden ikisini de kullanır.

**Teknoloji:** mevcut yığın + `@google-cloud/vision` 5, `tesseract.js` 6 (+ `tesseract.js-core`, `@tesseract.js-data/eng`), `@fontsource-variable/inter`.

**Spec:** `docs/superpowers/specs/2026-12-19-kamera-ve-yeni-tasarim-design.md` (önceki: `2026-12-19-arac-yikama-takip-design.md`)

## Global Kısıtlar
- Fotoğraf hiçbir yere yazılmaz (Storage, Firestore, log yok).
- İşaretleme her zaman onay kartından geçer; okuyucu yalnız aday üretir.
- Küçültme: en uzun kenar 1600 px, JPEG kalite 0.85; `readPlate` 1,5 MB üstünü reddeder.
- `readPlate` yalnız üye (users belgesi olan) çağırır. Bölge `europe-west1`.
- Arayüz metinleri Türkçe. Koyu tema `prefers-color-scheme` ile.

## İnceleme Odağı (Review Focus)
1. OCR plakayı karışık harf/rakamla okur (`34 A8C 123`, `O6 A 1234`) → karışıklık düzeltmesiyle doğru araç önerilir. Test: Task 1.
2. Fotoğrafta birden çok yazı (bayi adı, "TR", telefon numarası) → yalnız geçerli plaka adayları döner, beklenen araçla eşleşen öne gelir. Test: Task 1.
3. Okunan plaka bugün beklenmiyor / zaten işaretli → onay kartı bunu söyler, işaretleme düğmesi çıkmaz. Test: Task 4.
4. Okuma hata verir veya boş döner → "Plaka okunamadı" + tekrar çek / yaz seçenekleri; uygulama takılmaz. Test: Task 4.
5. Üye olmayan hesap veya dev görüntü `readPlate`'e gelir → reddedilir, Vision çağrılmaz. Test: Task 2.

---

### Task 1: Metinden plaka çıkarma ve eşleştirme
**Files:** Create `shared/src/plateOcr.ts`; Test `shared/test/plateOcr.test.ts`
**Interfaces — Produces:** `extractPlates(text: string): string[]` (normalize plakalar, tekrarsız, metindeki sırayla); `matchPlate(candidates: string[], expected: Vehicle[], all: Vehicle[]): { vehicle: Vehicle | null; plate: string | null; near: Vehicle[] }` — `vehicle` tam ya da karışıklık-düzeltmeli eşleşme (önce beklenenler, sonra tüm araçlar), `near` 1 karakter farklı en fazla 3 beklenen araç.
- [ ] Test: `extractPlates('TR\n34 ABC 123')` → `['34ABC123']`; `'34 ABC\n123'` → `['34ABC123']`; `'OTO YIKAMA 0532 123 45 67\n06 A 1234'` → `['06A1234']`; `'xyz'` → `[]`.
- [ ] Test: `matchPlate(['34A8C123'], [v34ABC123], ...)` → vehicle `34ABC123`; `['O6A1234']` (O harfi) → `06A1234`; `['34ABC124']` → vehicle null, near `[34ABC123]`; beklenmeyen ama kayıtlı araç → `vehicle` o araç.
- [ ] FAIL → uygula (aday üretimi: harf/rakam dışını ayır, ardışık 2–4 token birleşimlerini `normalizePlate`+`isValidPlate` ile dene; karışıklık: rakam bölgesinde O→0 I→1 B→8 S→5 Z→2 G→6, harf bölgesinde tersi) → PASS → commit `plaka okuma kuralları`.

### Task 2: `readPlate` Cloud Function
**Files:** Create `functions/src/readPlate.ts`; Modify `functions/src/index.ts`, `functions/package.json`; Test `functions/test/readPlate.test.ts`
**Interfaces — Produces:** `readPlateCore(db: Firestore, callerUid: string | undefined, input: { image: string /*base64 JPEG*/ }, ocr: (img: Buffer) => Promise<string>): Promise<{ text: string }>`; callable `readPlate` (`@google-cloud/vision` `ImageAnnotatorClient.textDetection`, `fullTextAnnotation.text`).
- [ ] Test (emülatör): üye olmayan → `permission-denied`, ocr çağrılmaz; base64 1,5 MB üstü → `invalid-argument`; geçerli → ocr'nin metni döner; çağrıdan sonra hiçbir koleksiyonda yeni belge yok.
- [ ] FAIL → uygula → PASS (`npm run test:functions`) → commit `plaka okuma fonksiyonu`.

### Task 3: Veri katmanında okuma (Firebase + demo Tesseract)
**Files:** Modify `web/src/data/store.ts`, `firebaseStore.ts`, `demoStore.ts`; Create `web/src/lib/image.ts`, `web/src/lib/tesseract.ts`; Modify `web/vite.config.ts` (Tesseract çalışan/çekirdek/dil dosyalarını `ocr/` altına kopyalar); Test `web/src/data/demoStore.test.ts`
**Interfaces — Produces:** `DataStore.readPlate(image: Blob): Promise<string>`; `downscale(file: Blob, max = 1600): Promise<Blob>`; `ocrInBrowser(image: Blob): Promise<string>` (tembel yüklenir, `ocr/` yerel yolları, karakter beyaz listesi `A-Z0-9 `).
- [ ] Test: demo store `readPlate`, enjekte edilen tarayıcı okuyucusunun metnini döndürür (`createDemoStore(clock, { ocr })`).
- [ ] FAIL → uygula → PASS → commit `okuma veri katmanı`.

### Task 4: Kamera düğmesi ve onay kartı
**Files:** Create `web/src/pages/ScanSheet.tsx`, `web/src/CameraButton.tsx`; Modify `web/src/pages/DayView.tsx`; Test `web/src/pages/ScanSheet.test.tsx`
**Interfaces — Consumes:** `extractPlates`, `matchPlate`, `store.readPlate`, `downscale`.
- Akış: düğme → dosya/kamera → "Okunuyor…" → kart. Metinler (tam): `Geldi olarak işaretle`, `Bu aracın bugün yıkama günü değil.`, `Bu araç zaten işaretli.`, `Plaka okunamadı. Tekrar çekin ya da plakayı yazın.`, `Bunu mu demek istediniz?`, `Tekrar çek`, `Elle düzelt`.
- [ ] Test (okuyucu sahte): tam eşleşme → kartta plaka+sahip, düğmeye basınca sayaç 71/100; yakın öneri → `Bunu mu demek istediniz?` ve öneriye dokununca işaretler; beklenmeyen araç → uyarı, düğme yok; okuyucu hata/boş → okunamadı metni; elle düzelt kutusuna doğru plaka yazınca işaretler.
- [ ] FAIL → uygula → PASS → commit `kamerayla plaka okuma`.

### Task 5: Yeni tasarım
**Files:** Modify `web/src/styles.css` (yeniden yazım), `web/src/App.tsx`, `web/src/main.tsx` (Inter), `web/src/pages/*.tsx` (yapı/ sınıflar), `web/src/Modal.tsx` (alttan açılan pencere); Create `web/src/Ring.tsx`
**Interfaces — Produces:** `<Ring value={0..1} label={string} />` (SVG ilerleme halkası).
- Görsel: açık zeminde beyaz, gölgesiz-yumuşak kartlar; ana renk mavi `#2563eb`, başarı yeşil, uyarı kırmızı; Inter; başlık bandı yok — sayfa başlığı içerikte; alt sekme çubuğu buzlu cam; kamera düğmesi alt ortada yüzen yuvarlak; koyu tema.
- [ ] Mevcut tüm testler yeşil kalır (`npm test`); Ring için test: `value 0.7` → `aria-label` `%70`.
- [ ] Ekran görüntüleriyle (telefon boyutu, açık+koyu) göz kontrolü. Commit `yeni tasarım`.

### Task 6: Demo, kılavuz, tüm testler
**Files:** Modify `README.md` (Cloud Vision API'yi açma adımı, kamera kullanımı), `package.json`
- [ ] `npm run test:all` yeşil; `npm run build:embed` çıktısında `ocr/` dosyaları var; demo sayfası güncellenir.
- [ ] Commit `kamera ve tasarım: kılavuz ve demo`.

### Task 7: Yıkayan personel kaydı ve personel raporu
(Kullanıcı ekledi: "yıkayan kişinin kayıt edilmesi lazım", "1 yönetici 6 personel gibi düşün".)
**Files:** Modify `shared/src/types.ts`, `shared/src/reports.ts`, `firestore.rules`, `functions/src/users.ts`, `web/src/data/*`, `web/src/pages/{ScanSheet,DayView,Reports}.tsx`, `e2e/seed.mjs`, `scripts/create-admin.mjs`; Test `shared/test/reports.test.ts`, `rules-test/firestore.rules.test.ts`, `functions/test/users.test.ts`, `web/src/pages/ScanSheet.test.tsx`, `web/src/pages/Reports.test.tsx`
**Kararlar:** Her personelin kendi girişi vardır; onay kartında "Yıkayan" varsayılan olarak giriş yapan kişidir, değiştirilebilir (ortak telefon için). Yetkili gün detayında yıkayanı düzeltebilir. Eski kayıtlarda yıkayan yoksa işaretleyen kişi sayılır.
**Interfaces — Produces:**
- `Visit.washedBy?: string`, `Visit.washedByName?: string`; `Washer { uid: string; name: string; active: boolean }`.
- `washers/{uid}` koleksiyonu (ad listesi; üyeler okur, yalnız sunucu/yetkili yazar) — `createUserCore` ve `create-admin` yazar.
- `DataStore.markArrived(date, plateNorm, uid, washer?: { uid: string; name: string })`, `DataStore.setWasher(date, plateNorm, washer)`, `DataStore.watchWashers(cb)`.
- `washerReport(visits: Visit[], washers: Washer[], days: string[]): WasherStat[]` — `WasherStat { uid, name, washed, daysWorked, perDay, busiestDate: string | null, busiestCount }`, `washed` azalan.
- Kurallar: visit `washedBy` varsa `washers/{washedBy}` mevcut olmalı; yetkili yalnız `washedBy/washedByName` alanlarını güncelleyebilir.
- [ ] Testler: `washerReport` (eski kayıt markedBy'a düşer, gün ortalaması, en yoğun gün); kurallar (olmayan yıkayan reddedilir, yetkili yıkayanı değiştirir, personel değiştiremez); `createUserCore` `washers/{uid}` yazar; onay kartında yıkayan değiştirilince kayıt o kişiye yazılır; Raporlar "Personel" sekmesi.
- [ ] FAIL → uygula → PASS → commit `yıkayan personel ve personel raporu`.
