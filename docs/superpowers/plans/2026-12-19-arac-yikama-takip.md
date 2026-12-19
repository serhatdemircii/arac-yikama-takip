# Araç Yıkama Takip — Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Hedef:** Plakayla araç kaydı, yıkama günü "geldi" işaretleme, gün sonu "gelmeyen araçlar" push bildirimi ve raporlama yapan telefona kurulabilir web uygulaması (PWA).

**Mimari:** Tüm iş kuralları (plaka, takvim, özet, rapor, Excel ayrıştırma) `shared/` altında saf TypeScript fonksiyonlarıdır ve birim testlidir; hem web uygulaması hem Cloud Functions bunları kullanır. Veri Firestore'da, kimlik Firebase Auth'ta; gün sonu işi 15 dakikada bir çalışan zamanlanmış fonksiyondur, bildirim FCM ile gider.

**Teknoloji:** TypeScript 5, Vite 6 + React 18 + React Router 7, vite-plugin-pwa, Firebase JS SDK 11 (Auth, Firestore, Messaging), firebase-functions v6 (2. nesil) + firebase-admin 13, SheetJS (`xlsx`), Vitest, `@firebase/rules-unit-testing`, Firebase Emulator Suite, esbuild (fonksiyon paketleme).

**Spec:** `docs/superpowers/specs/2026-12-19-arac-yikama-takip-design.md`

## Global Kısıtlar
- Arayüz metinlerinin tamamı Türkçe.
- Saat dilimi `Europe/Istanbul` (sabit UTC+3, yaz saati yok). "Gün" = İstanbul tarihi, `YYYY-MM-DD` dizesi; ayrıca `dayKey = yyyymmdd` sayısı.
- Haftanın günü kodlaması: `0=Pazar … 6=Cumartesi` (JS `getDay` ile aynı).
- Benzersiz araç anahtarı normalize plaka (`34ABC123`); görüntüleme `34 ABC 123`.
- Visit belge kimliği `${date}_${plateNorm}` — aynı araç aynı gün iki kez sayılamaz.
- Bildirim saati varsayılanı `18:00`; ayarlardan değişir.
- Firestore bölgesi `eur3` (AB), Functions bölgesi `europe-west1`.
- Kişisel veriye (ad, telefon) yalnızca giriş yapmış kullanıcı erişir.
- Node 20.

## İnceleme Odağı (Review Focus)
1. Gün sonu fonksiyonu bir günü iki kez bildirebilir (15 dk'da bir çalışır) → `days/{date}.notifiedAt` doluysa tekrar göndermez. Test: Task 6.
2. Gece yarısına yakın UTC/İstanbul farkı: UTC 21:30 = İstanbul ertesi gün 00:30 → `istanbulDate` ertesi günü döndürür. Test: Task 2.
3. Excel'de plaka farklı yazımlarla iki kez geçerse (`34 abc 123`, `34-ABC-123`) → tek araç, ikinci satır "yinelenen plaka" hatası. Test: Task 4.
4. Araç yıkama gününden sonra pasife alındı ya da sonradan eklendi → eklenmeden önceki / pasif olduğu günlerde "beklenen" sayılmaz. Test: Task 2 (`createdAt`, `deactivatedAt`).
5. Personel geçmiş bir günü değiştirmeye çalışır → kurallar reddeder; yetkili yapabilir ve `audit` kaydı oluşur. Test: Task 5.

---

## Dosya Yapısı
```
package.json              # npm workspaces: shared, web, functions; ortak scriptler
tsconfig.base.json
firebase.json  .firebaserc  firestore.rules  firestore.indexes.json
shared/src/plate.ts        # plaka normalize/biçim/doğrulama
shared/src/schedule.ts     # İstanbul tarihi, beklenen araçlar
shared/src/reports.ts      # gün özeti, dönem raporu, kişi raporu, sık aksatanlar
shared/src/importVehicles.ts # Excel/CSV satırlarını araçlara çevirme
shared/src/types.ts        # Vehicle, Visit, DaySummary, ... tipleri
shared/test/*.test.ts
functions/src/index.ts     # export'lar
functions/src/endOfDay.ts  # zamanlanmış gün sonu işi
functions/src/users.ts     # callable: createUser, setRole
functions/test/*.test.ts   # emülatöre karşı
rules-test/firestore.rules.test.ts
web/index.html  web/vite.config.ts  web/public/firebase-messaging-sw.js  web/public/icons/*
web/src/firebase.ts  web/src/auth/*  web/src/pages/{Today,Vehicles,Reports,Settings,Login,DayDetail}.tsx
web/src/lib/{exportXlsx.ts,push.ts}
README.md                  # Türkçe kurulum kılavuzu
```

## Ortak Tipler (`shared/src/types.ts`) — tüm görevler bunları kullanır
```ts
export type Weekday = 0|1|2|3|4|5|6;
export interface Vehicle { plateNorm: string; plate: string; ownerName: string; ownerPhone: string;
  washDays: Weekday[]; note: string; active: boolean; createdDate: string; deactivatedDate: string | null; }
export interface Visit { date: string; dayKey: number; plateNorm: string; markedAt: Date; markedBy: string; }
export interface DayInfo { date: string; holiday: boolean; }
export interface DaySummary { date: string; expected: number; arrived: number; missing: string[]; holiday: boolean; }
export interface VehicleStat { plateNorm: string; plate: string; ownerName: string; expected: number; arrived: number; missed: number; rate: number; }
export interface OwnerStat { ownerName: string; vehicles: number; expected: number; arrived: number; missed: number; rate: number; }
export type Role = 'staff' | 'admin';
```
`rate` = `expected === 0 ? 1 : arrived / expected`, 0–1 arası.

---

### Task 1: Depo iskeleti + plaka modülü

**Files:** Create: `package.json`, `tsconfig.base.json`, `.gitignore`, `shared/package.json`, `shared/tsconfig.json`, `shared/src/types.ts`, `shared/src/plate.ts`; Test: `shared/test/plate.test.ts`

**Interfaces:**
- Produces: `normalizePlate(input: string): string`, `formatPlate(plateNorm: string): string`, `isValidPlate(plateNorm: string): boolean`, `shared/src/types.ts` tipleri.

- [ ] **Step 1:** npm workspaces kökünü kur (`shared`, `web`, `functions`); kök `npm test` = `vitest run` tüm workspace'lerde. `shared` paket adı `@ayt/shared`.
- [ ] **Step 2: Başarısız testi yaz**
```ts
expect(normalizePlate(' 34 abc 123 ')).toBe('34ABC123');
expect(normalizePlate('34-abc-123')).toBe('34ABC123');
expect(normalizePlate('06 çğ 01')).toBe('06ÇĞ01'); // Türkçe büyük harf (toLocaleUpperCase('tr'))
expect(normalizePlate('35 i 1234')).toBe('35İ1234');
expect(formatPlate('34ABC123')).toBe('34 ABC 123');
expect(formatPlate('6A1234')).toBe('6A1234'); // geçersizse olduğu gibi
expect(isValidPlate('34ABC123')).toBe(true);
expect(isValidPlate('01A1234')).toBe(true);
expect(isValidPlate('82AB123')).toBe(false); // il kodu 01–81
expect(isValidPlate('34ABCD12')).toBe(false); // harf 1–3
expect(isValidPlate('34AB1')).toBe(false);    // rakam 2–4
```
- [ ] **Step 3:** `npx vitest run shared/test/plate.test.ts` → FAIL (modül yok).
- [ ] **Step 4:** `plate.ts`'i uygula. Normalize: `toLocaleUpperCase('tr-TR')`, harf/rakam dışını sil. Geçerlilik: `/^(0[1-9]|[1-7][0-9]|8[01])([A-ZÇĞİÖŞÜ]{1,3})(\d{2,4})$/`.
- [ ] **Step 5:** Test → PASS.
- [ ] **Step 6:** Commit `iskelet ve plaka modülü`.

### Task 2: Takvim — İstanbul tarihi ve beklenen araçlar

**Files:** Create `shared/src/schedule.ts`; Test `shared/test/schedule.test.ts`

**Interfaces:**
- Produces: `istanbulDate(now: Date): string`, `dayKeyOf(date: string): number`, `weekdayOf(date: string): Weekday`, `isExpected(v: Vehicle, date: string): boolean`, `expectedVehicles(vehicles: Vehicle[], day: DayInfo): Vehicle[]`, `datesBetween(from: string, to: string): string[]` (iki uç dahil).

- [ ] **Step 1: Testler**
```ts
expect(istanbulDate(new Date('2026-12-21T20:59:00Z'))).toBe('2026-12-21');
expect(istanbulDate(new Date('2026-12-21T21:30:00Z'))).toBe('2026-12-22');
expect(dayKeyOf('2026-12-22')).toBe(20261222);
expect(weekdayOf('2026-12-22')).toBe(2); // Salı
const v = { ...base, washDays: [2], createdDate: '2026-12-01', deactivatedDate: null, active: true };
expect(isExpected(v, '2026-12-22')).toBe(true);
expect(isExpected(v, '2026-12-23')).toBe(false);                 // Çarşamba
expect(isExpected({ ...v, createdDate: '2026-12-23' }, '2026-12-22')).toBe(false); // eklenmeden önce
expect(isExpected({ ...v, active: false, deactivatedDate: '2026-12-22' }, '2026-12-22')).toBe(false); // o gün ve sonrası beklenmez
expect(isExpected({ ...v, active: false, deactivatedDate: '2026-12-23' }, '2026-12-22')).toBe(true);  // geçmiş rapor korunur
expect(expectedVehicles([v], { date: '2026-12-22', holiday: true })).toEqual([]);
expect(datesBetween('2026-12-30', '2027-01-02')).toEqual(['2026-12-30','2026-12-31','2027-01-01','2027-01-02']);
```
- [ ] **Step 2:** FAIL doğrula.
- [ ] **Step 3:** Uygula. `istanbulDate`: `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' })`. Tarih aritmetiği UTC öğlende yapılır (gün kaymasın).
- [ ] **Step 4:** PASS. **Step 5:** Commit `takvim kuralları`.

### Task 3: Raporlar

**Files:** Create `shared/src/reports.ts`; Test `shared/test/reports.test.ts`

**Interfaces:**
- Consumes: Task 2 `expectedVehicles`, `datesBetween`.
- Produces: `summarizeDay(vehicles: Vehicle[], day: DayInfo, visits: Visit[]): DaySummary`; `periodReport(vehicles: Vehicle[], days: DayInfo[], visits: Visit[]): VehicleStat[]` (gelme oranı artan, eşitlikte `missed` azalan, sonra plaka); `ownerReport(stats: VehicleStat[]): OwnerStat[]` (`ownerName` boşluk/harf büyüklüğü fark etmeden gruplanır, oran artan); `worstOffenders(stats: VehicleStat[], limit: number): VehicleStat[]` (`missed > 0` olanlar, `missed` azalan).

- [ ] **Step 1: Testler** — 3 araç (A: Salı, B: Salı, C: Çarşamba), 2026-12-22 için visit yalnız A:
```ts
expect(summarizeDay(vs, { date: '2026-12-22', holiday: false }, visits))
  .toEqual({ date: '2026-12-22', expected: 2, arrived: 1, missing: ['B_NORM'], holiday: false });
// yıkama günü olmayan aracın visit'i "arrived"a sayılmaz ama hata da vermez
// tatilde: expected 0, arrived 0, missing [], holiday true
// periodReport 2026-12-22..2026-12-29: A expected 2 arrived 1 rate 0.5; C expected 1 arrived 0 rate 0
// ownerReport: aynı kişiye ait A ve B → vehicles 2, expected/arrived toplanır
// worstOffenders(stats, 1) → en çok kaçıran tek araç
```
- [ ] **Step 2–4:** FAIL → uygula → PASS. **Step 5:** Commit `rapor hesapları`.

### Task 4: Excel/CSV içe aktarma ayrıştırıcısı

**Files:** Create `shared/src/importVehicles.ts`; Test `shared/test/importVehicles.test.ts`

**Interfaces:**
- Consumes: Task 1 `normalizePlate`, `isValidPlate`, `formatPlate`.
- Produces: `parseWashDays(text: string): Weekday[] | null`; `parseVehicleRows(rows: Record<string, unknown>[], existing: Set<string>, today: string): { vehicles: Vehicle[]; errors: { row: number; message: string }[] }`. Sütun başlıkları (harf büyüklüğü/Türkçe karakter duyarsız): `Plaka`, `Sahibi`, `Telefon`, `Yıkama Günü`, `Not`. `row` = Excel satır no (başlık 1, ilk veri 2).

- [ ] **Step 1: Testler**
```ts
expect(parseWashDays('Salı, Cuma')).toEqual([2, 5]);
expect(parseWashDays('pazartesi')).toEqual([1]);
expect(parseWashDays('sali')).toEqual([2]);       // ASCII yazım da kabul
expect(parseWashDays('Ctesi')).toBeNull();
// aynı dosyada '34 abc 123' ve '34-ABC-123' → 1 araç + { row: 3, message: 'Yinelenen plaka: 34 ABC 123' }
// existing içinde olan plaka → { message: 'Bu plaka zaten kayıtlı: 34 ABC 123' }
// geçersiz plaka → 'Geçersiz plaka: ...'; gün yok/okunamıyor → 'Yıkama günü okunamadı: ...'
// geçerli satırda createdDate = today, active true, deactivatedDate null
```
- [ ] **Step 2–4:** FAIL → uygula → PASS. **Step 5:** Commit `araç içe aktarma`.

### Task 5: Firebase yapılandırması + güvenlik kuralları

**Files:** Create `firebase.json`, `.firebaserc` (proje kimliği yer tutucu `arac-yikama-takip`), `firestore.rules`, `firestore.indexes.json`; Test `rules-test/firestore.rules.test.ts`

**Veri modeli:** `vehicles/{plateNorm}` (Vehicle), `visits/{date}_{plateNorm}` (Visit, `markedAt` sunucu zamanı), `days/{date}` (`holiday`, `summary`, `notifiedAt`), `users/{uid}` (`name`, `role`, `fcmTokens: string[]`), `settings/app` (`notifyTime: 'HH:MM'`), `audit/{autoId}` (`at`, `by`, `action: 'visit_add'|'visit_remove'`, `date`, `plateNorm`).

**Kurallar:**
- Giriş yapmamış: hiçbir şey.
- Herkes (giriş yapmış): `vehicles`, `visits`, `days`, `settings` okur; kendi `users` belgesini okur ve yalnız `fcmTokens` alanını günceller.
- Personel: `visits` oluşturur/siler yalnızca `dayKey` bugünün İstanbul `dayKey`'i ise (`request.time + duration.value(3,'h')` → `year*10000+month*100+day`) ve `markedBy == request.auth.uid`, `markedAt == request.time`.
- Yetkili: her koleksiyonda yazma; her `users` okuma. Rol `users/{uid}.role`'dan okunur.
- `audit`: yalnız yetkili okur; oluşturma her giriş yapmışa açık, `by == request.auth.uid`; güncelleme/silme yok.
- `days/*.summary`, `notifiedAt`: istemci yazamaz (yalnız Admin SDK); yetkili yalnız `holiday` alanını yazar.

- [ ] **Step 1: Testler** (emülatör): misafir okuyamaz; personel bugünkü visit'i yazar ✓; personel dünkü visit'i yazamaz ✗; personel araç ekleyemez ✗; yetkili dünkü visit'i yazar ✓; personel başkasının `users` belgesini okuyamaz ✗; personel kendi `role` alanını `admin` yapamaz ✗; yetkili `days/x.notifiedAt` yazamaz ✗.
- [ ] **Step 2:** `npx firebase emulators:exec --only firestore "npx vitest run rules-test"` → FAIL.
- [ ] **Step 3:** Kuralları yaz. **Step 4:** PASS. **Step 5:** Commit `firestore kuralları`.

### Task 6: Cloud Functions — gün sonu bildirimi ve kullanıcı yönetimi

**Files:** Create `functions/package.json`, `functions/tsconfig.json`, `functions/build.mjs` (esbuild: `src/index.ts` → `lib/index.js`, `@ayt/shared` paketin içine gömülür), `functions/src/{index,endOfDay,users}.ts`; Test `functions/test/endOfDay.test.ts`, `functions/test/users.test.ts`

**Interfaces:**
- Consumes: `istanbulDate`, `summarizeDay`, `formatPlate`.
- Produces:
  - `runEndOfDay(db: Firestore, messaging: Messaging, now: Date): Promise<'not_yet'|'already_sent'|'sent'>` — saf çekirdek; `endOfDay` = `onSchedule({ schedule: 'every 15 minutes', timeZone: 'Europe/Istanbul', region: 'europe-west1' })` bunu çağırır.
  - `createUser` callable `{ email, password, name, role } → { uid }`, `setRole` callable `{ uid, role } → {}`; çağıran yetkili değilse `permission-denied`.
- Bildirim metni (tam): başlık `Yıkama günü özeti`; gövde `Bugün {missing} araç yıkamaya gelmedi ({arrived}/{expected} geldi).`; herkes geldiyse `Bugün tüm araçlar geldi ({expected}/{expected}).`; beklenen 0 veya tatilse bildirim yok ama özet yazılır. `data.url = /gun/{date}`.
- Geçersizleşen FCM jetonları (`messaging/registration-token-not-registered`) kullanıcı belgesinden silinir.

- [ ] **Step 1: Testler** (emülatör + `messaging` sahte nesnesi): saat 17:59 → `not_yet`; 18:00 → `sent`, `days/{date}.summary` ve `notifiedAt` yazıldı, sahte messaging 1 kez yalnız yetkili jetonlarıyla çağrıldı, gövde tam metin; aynı gün ikinci çağrı → `already_sent`, messaging tekrar çağrılmadı; tatilde → özet yazılır, mesaj yok; `notifyTime` `17:30` ayarlıyken 17:45 → `sent`. `createUser`: personel çağırırsa `permission-denied`; yetkili çağırırsa Auth'ta kullanıcı ve `users/{uid}` oluşur.
- [ ] **Step 2–4:** FAIL → uygula → PASS (`npx firebase emulators:exec --only firestore,auth "npm -w functions test"`). **Step 5:** Commit `gün sonu bildirimi ve kullanıcı yönetimi`.

### Task 7: Web iskeleti, giriş ve roller

**Files:** Create `web/package.json`, `web/vite.config.ts` (vite-plugin-pwa; manifest adı `Araç Yıkama Takip`, kısa ad `Yıkama`, `lang: 'tr'`, `display: 'standalone'`, tema `#0b6bcb`), `web/index.html`, `web/public/icons/` (192, 512, maskable), `web/src/{main.tsx,App.tsx,firebase.ts}`, `web/src/auth/{AuthProvider.tsx,RequireRole.tsx}`, `web/src/pages/Login.tsx`; Test `web/src/auth/RequireRole.test.tsx` (Vitest + Testing Library)

**Interfaces:**
- Produces: `useAuth(): { user: { uid: string; name: string; role: Role } | null; loading: boolean; signOut(): Promise<void> }`; `<RequireRole role="admin">`; `firebase.ts` → `db`, `auth`, `functions`, `app` (`import.meta.env.VITE_FIREBASE_*`; `VITE_USE_EMULATORS=1` ise emülatörlere bağlanır).
- Yönlendirme: `/` Bugün, `/araclar`, `/raporlar` (yetkili), `/ayarlar` (yetkili), `/gun/:date`, `/giris`. Alt sekme çubuğu; personel yalnız Bugün ve Araçlar'ı görür.

- [ ] **Step 1: Test:** `RequireRole` personel için `/raporlar`'da "Bu sayfayı görme yetkiniz yok." metnini gösterir; yetkili için içeriği gösterir; oturum yoksa `/giris`'e yönlendirir.
- [ ] **Step 2–4:** FAIL → uygula → PASS. Giriş hatası metni: `E-posta veya şifre hatalı.`
- [ ] **Step 5:** `npm -w web run build` başarılı. Commit `web iskeleti ve giriş`.

### Task 8: Araçlar ekranı ve Excel'den yükleme

**Files:** Create `web/src/pages/Vehicles.tsx`, `web/src/pages/VehicleForm.tsx`, `web/src/pages/ImportVehicles.tsx`, `web/src/data/vehicles.ts`; Test `web/src/pages/VehicleForm.test.tsx`

**Interfaces:**
- Consumes: Task 1, Task 4.
- Produces (`data/vehicles.ts`): `useVehicles(): Vehicle[]` (canlı dinleme), `saveVehicle(v: Vehicle): Promise<void>`, `deactivateVehicle(plateNorm: string, today: string): Promise<void>`, `importVehicles(vs: Vehicle[]): Promise<void>` (500'lük batch'ler).
- Liste: arama (plaka/sahip), pasifler ayrı filtre. Form: plaka (anlık biçim önizleme), sahip, telefon, gün seçici (Pzt…Paz düğmeleri), not. Silme yerine "Pasife al" (geçmiş raporlar bozulmasın). Yükleme ekranı: dosya seç → önizleme tablosu + hatalar → "{n} aracı kaydet". Şablon `.xlsx` indirilebilir.

- [ ] **Step 1: Test:** form geçersiz plakada `Geçersiz plaka` gösterir ve kaydetmez; gün seçilmezse `En az bir yıkama günü seçin`; kayıtlı plaka tekrar eklenirse `Bu plaka zaten kayıtlı`.
- [ ] **Step 2–4:** FAIL → uygula → PASS. **Step 5:** Commit `araçlar ekranı`.

### Task 9: Bugün ekranı (geldi işaretleme)

**Files:** Create `web/src/pages/Today.tsx`, `web/src/pages/DayDetail.tsx`, `web/src/data/visits.ts`; Test `web/src/pages/Today.test.tsx`

**Interfaces:**
- Consumes: `istanbulDate`, `expectedVehicles`, `summarizeDay`, `normalizePlate`, `dayKeyOf`.
- Produces: `markArrived(date: string, plateNorm: string, uid: string): Promise<void>` ve `unmarkArrived(...)` — visit + `audit` kaydını tek batch'te yazar; `useVisits(date: string): Visit[]`; `useDay(date: string): DayInfo`.
- Ekran: üstte büyük sayaç `70 / 100 geldi`; plaka kutusu (normalize ederek bugünkü beklenenlerde ön ek eşleşmesi, ilk 5 öneri; tam eşleşmede Enter ile işaretler ve kutuyu temizler); "Gelmeyenler" / "Gelenler" sekmeleri; her satırda dokununca işaretle / geri al (geri al onay ister). Bugün yıkama günü olmayan plaka girilirse: `Bu aracın bugün yıkama günü değil.` ve yine de işaretleme seçeneği yok. Tatil günü: `Bugün tatil olarak işaretli.`
- `DayDetail` (`/gun/:date`): o günün özeti ve gelmeyenler listesi (plaka, sahip, telefona dokununca arama `tel:`); yetkili geçmiş günde işaretleme/geri alma yapabilir.

- [ ] **Step 1: Test** (Firestore modülü mock'lu): beklenen 3 araç, 1 visit → `1 / 3 geldi`; `34abc` yazıp önerinin `34 ABC 123` olması; Enter → `markArrived` doğru argümanlarla çağrılır; beklenmeyen plaka → uyarı metni.
- [ ] **Step 2–4:** FAIL → uygula → PASS. **Step 5:** Commit `bugün ekranı`.

### Task 10: Raporlar ekranı ve dışa aktarma

**Files:** Create `web/src/pages/Reports.tsx`, `web/src/lib/exportXlsx.ts`; Test `web/src/lib/exportXlsx.test.ts`

**Interfaces:**
- Consumes: `periodReport`, `ownerReport`, `worstOffenders`, `datesBetween`, `summarizeDay`.
- Produces: `toSheetRows(stats: VehicleStat[]): (string|number)[][]` — başlık `['Plaka','Sahibi','Beklenen','Gelen','Gelmeyen','Gelme Oranı (%)']`, oran tam sayıya yuvarlanır; `downloadXlsx(filename: string, sheets: Record<string, (string|number)[][]>): void`.
- Ekran: tarih aralığı (hazır: Bu hafta, Geçen hafta, Bu ay, Geçen ay, Özel); sekmeler: Günlük (gün listesi, her gün `beklenen/gelen/gelmeyen`, dokununca `/gun/:date`), Araçlar, Kişiler, Sık Aksatanlar (ilk 20). "Excel indir" (tüm sekmeler ayrı sayfa, dosya `yikama-raporu_{from}_{to}.xlsx`), "Yazdır / PDF" (`window.print()` + yazdırma CSS'i). Veri: aralıktaki `visits` (`date` aralık sorgusu) ve `days` tek seferde çekilir.

- [ ] **Step 1: Test:** `toSheetRows` başlığı ve `rate 0.666…` → `67`.
- [ ] **Step 2–4:** FAIL → uygula → PASS. **Step 5:** Commit `raporlar`.

### Task 11: Ayarlar, kullanıcılar, tatil ve push bildirim izni

**Files:** Create `web/src/pages/Settings.tsx`, `web/src/lib/push.ts`, `web/public/firebase-messaging-sw.js`; Test `web/src/lib/push.test.ts`

**Interfaces:**
- Consumes: Task 6 callable'ları.
- Produces: `pushSupport(): 'ok' | 'needs_install' | 'unsupported' | 'denied'` (iOS'ta `navigator.standalone` değilse `needs_install`); `enablePush(uid: string): Promise<void>` (izin iste, `getToken` + VAPID anahtarı `VITE_FIREBASE_VAPID_KEY`, `arrayUnion` ile `fcmTokens`'a ekle).
- Ayarlar: bildirim saati (`HH:MM`); tatil günleri (tarih ekle/kaldır → `days/{date}.holiday`); kullanıcılar listesi + "Kullanıcı ekle" (ad, e-posta, geçici şifre, rol) + rol değiştir; "Bildirimleri aç" düğmesi ve durum metni (`needs_install` için: `iPhone'da bildirim için önce Paylaş → Ana Ekrana Ekle ile uygulamayı kurun.`). Service worker bildirime tıklanınca `data.url`'yi açar.

- [ ] **Step 1: Test:** `pushSupport` dört durumu doğru döndürür (navigator/Notification mock'lu).
- [ ] **Step 2–4:** FAIL → uygula → PASS. **Step 5:** Commit `ayarlar ve bildirim izni`.

### Task 12: Uçtan uca doğrulama ve kurulum kılavuzu

**Files:** Create `README.md`, `scripts/create-admin.ts` (Admin SDK ile Auth kullanıcısı + `users/{uid}` `role: admin`; `npm run create-admin -- <e-posta> <şifre> <ad>`), `scripts/seed-emulator.ts` (1 yetkili, 1 personel, 100 araç; Salı yıkama günü), `e2e/smoke.spec.ts` (Playwright)

- [ ] **Step 1:** Smoke testi: emülatör + `vite preview`; personel giriş yapar, 3 plaka işaretler, sayaç `3 / 100 geldi`; yetkili `/raporlar`'da bugünü görür ve Excel indirir; `runEndOfDay` tetiklenince `days/{date}.summary.missing.length === 97`.
- [ ] **Step 2:** `npm test` ve `npx playwright test --trace off` geçer.
- [ ] **Step 3:** README (Türkçe): Firebase projesi açma (Blaze planı, AB bölgesi), web uygulaması ekleyip `.env` doldurma, VAPID anahtarı, ilk yetkiliyi oluşturma (`npm run create-admin -- e-posta şifre ad`), `npm run deploy`, telefonda ana ekrana ekleme (Android/iPhone), bildirim izni, Excel şablonu.
- [ ] **Step 4:** Commit `kurulum kılavuzu ve uçtan uca test`.
